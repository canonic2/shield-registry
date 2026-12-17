// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, symlink, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {casesFile, directory, installRule, nodeInstallOptionsInventory, nodeInstallOptionsPack, previous, version}
  from '../../../src/packs/node/build-install-options.mjs';
import {installOptionsCases} from '../../../src/packs/node/install-options-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');
const json = async (name, root) => JSON.parse(await read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Node install options reproduces and preserves published policy and fixtures', async () => {
  const pack = await json('pack.yml');
  const old = await json('pack.yml', previous);
  assert.deepEqual(pack, await nodeInstallOptionsPack());
  const added = old.rules.filter(installRule).map(rule => `${rule.id}-options`);
  assert.equal(added.length, 10);
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.filter(rule => !added.includes(rule.id))}, old);
  assert.deepEqual(await json('commands.json'), await nodeInstallOptionsInventory());
  const inventoried = new Set((await json('commands.json')).commands.flatMap(command => command.rule_ids));
  for (const id of added) assert.ok(inventoried.has(id), id);
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(await caseFileNames(directory), [...await caseFileNames(previous), await casesFile()]);
  assert.deepEqual(await json(await casesFile()), installOptionsCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, installOptionsCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  assert.ok((await read('pack.yml')).length <= 1_048_576);
  const manifest = await json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function evaluate(pack, files, cwd, baseline = false) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml', pack),
    ...files.flatMap(file => ['--cases', file]),
    ...(baseline ? ['--with-pack', path('pack.yml', new URL('../../../packs/canonic/baseline/0.21.19/', import.meta.url))] : [])],
  {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  if (result.status !== 0) {
    const report = JSON.parse(result.stdout || '{}');
    assert.fail(JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  }
}

test('Shield decides install options and shell requests with and without Baseline', {skip: !process.env.SHIELD_BINARY}, async t => {
  const root = await mkdtemp(join(tmpdir(), 'shield-install-options-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await symlink(tmpdir(), join(root, 'linked'));
  const file = join(root, 'cases.json');
  const cases = [...installOptionsCases.cases, ...['loose', 'recommended', 'strict'].map(profile => ({
    name: `linked-folder-${profile}`, profile, expected: 'ask',
    argv: ['corepack', 'pnpm', '--dir', 'linked', 'install', '--reporter=append-only']}))];
  const shell = cases.map(({argv, ...row}) => ({...row, name: `${row.name}-shell`,
    input: {kind: 'shell', source: argv.map(value => `'${value.replaceAll("'", "'\\''")}'`).join(' '),
      dialect: 'bash', dialect_version: null, original_input: {}}}));
  await writeFile(file, JSON.stringify({schema_version: 1, cases: [...cases, ...shell]}));
  for (const baseline of [false, true]) evaluate(directory, [file], root, baseline);
  await writeFile(file, JSON.stringify({schema_version: 1, cases: installOptionsCases.cases.filter(row =>
    row.name.startsWith('install-options-reported-')).map(row => ({...row, expected: 'ask'}))}));
  evaluate(previous, [file], root);
});

test('Shield retains all earlier Node decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(name => path(name));
  for (let index = 0; index < files.length; index += 16) evaluate(directory, files.slice(index, index + 16));
});
