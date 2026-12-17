// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir, mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {casesFile, directory, inspectionRule, isCorepackRule, nodeCorepackVersionsPack, previous, version, versioned}
  from '../../../src/packs/node/build-corepack-versions.mjs';
import {corepackVersionCases, unversionedRows} from '../../../src/packs/node/corepack-version-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');
const json = async (name, root) => JSON.parse(await read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));
// In pack rule order.
const unchanged = ['version-help', 'node-unlisted', 'corepack-install', 'corepack-host-configuration'];

test('Node Corepack versions reproduces and changes only Corepack manager tokens', async () => {
  const pack = await json('pack.yml');
  const old = await json('pack.yml', previous);
  assert.deepEqual(pack, await nodeCorepackVersionsPack());
  assert.deepEqual(pack.rules.map(rule => rule.id), old.rules.map(rule => rule.id));
  // Undo the rewrite: every changed rule differs only by its versioned tokens.
  const restore = text => text.replace(/\{"regex":"\^\(\?:([a-z|]+)\)\(\?:@\[0-9A-Za-z\]\[0-9A-Za-z\.\+-\]\*\)\?\$"\}/g,
    (_, names) => JSON.stringify(names.includes('|') ? {one_of: names.split('|')} : names));
  const changed = [];
  for (const [index, rule] of pack.rules.entries()) {
    if (JSON.stringify(rule) === JSON.stringify(old.rules[index])) continue;
    changed.push(rule.id);
    assert.ok(isCorepackRule(rule), rule.id);
    if (rule.id !== inspectionRule) assert.deepEqual(JSON.parse(restore(JSON.stringify(rule))), old.rules[index], rule.id);
  }
  assert.deepEqual(pack.rules.filter(isCorepackRule).map(rule => rule.id).filter(id => !changed.includes(id)), unchanged);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  // The Corepack inspection route takes the direct rule's arguments.
  const direct = pack.rules.find(rule => rule.id === 'manager-inspection').conditions.arguments;
  const inspection = pack.rules.find(rule => rule.id === inspectionRule).conditions.arguments;
  assert.deepEqual(inspection, {...direct, prefix: [versioned({one_of: ['pnpm', 'yarn', 'yarnpkg']}), ...direct.prefix]});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(await caseFileNames(directory), [...await caseFileNames(previous), await casesFile()]);
  assert.deepEqual(await json(await casesFile()), corepackVersionCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, corepackVersionCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = await json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function evaluate(pack, file, cwd, baseline = false) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml', pack),
    '--cases', file,
    ...(baseline ? ['--with-pack', path('pack.yml', new URL('../../../packs/canonic/baseline/0.21.19/', import.meta.url))] : [])],
  {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  if (result.status !== 0) {
    const report = JSON.parse(result.stdout || '{}');
    assert.fail(JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  }
}

const shell = row => {
  const {argv, ...rest} = row;
  return {...rest, name: `${row.name}-shell`, input: {kind: 'shell', dialect: 'bash', dialect_version: null,
    original_input: {}, source: argv.map(value => `'${value.replaceAll("'", "'\\''")}'`).join(' ')}};
};

test('Shield decides versioned Corepack requests like unversioned ones', {skip: !process.env.SHIELD_BINARY}, async t => {
  const root = await mkdtemp(join(tmpdir(), 'shield-corepack-versions-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  await mkdir(join(root, 'packages/web'), {recursive: true});
  await writeFile(join(root, 'package.json'), '{"name":"demo","packageManager":"pnpm@11.9.0"}\n');
  const file = join(root, 'cases.json');
  const write = cases => writeFile(file, JSON.stringify({schema_version: 1, cases}));
  const notVersions = new Set(unversionedRows.map(([name]) => name));
  const versionRows = corepackVersionCases.cases.filter(row => !notVersions.has(row.name.replace(/^corepack-version-|-[a-z]+$/g, '')));
  // Each versioned decision is also its unversioned form's decision.
  const twins = versionRows.map(row => ({...row, name: `${row.name}-unversioned`,
    argv: [row.argv[0], row.argv[1].replace(/@.*/, ''), ...row.argv.slice(2)]}));
  await write([...corepackVersionCases.cases, ...twins, ...[...corepackVersionCases.cases, ...twins].map(shell)]);
  evaluate(directory, file, root);
  // With Baseline, version rows keep their decision; non-versions are refused.
  const withBaseline = corepackVersionCases.cases.map(row =>
    versionRows.includes(row) ? row : {...row, expected: 'deny'});
  await write([...withBaseline, ...withBaseline.map(shell)]);
  evaluate(directory, file, root, true);
  // Before: the reported request was refused with Baseline.
  await write(corepackVersionCases.cases.filter(row => row.name.startsWith('corepack-version-reported-'))
    .map(row => ({...row, expected: 'deny'})));
  evaluate(previous, file, root, true);
});

test('Shield retains all earlier Node decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(name => path(name));
  for (let index = 0; index < files.length; index += 16) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
      ...files.slice(index, index + 16).flatMap(file => ['--cases', file])],
    {encoding: 'utf8', timeout: 600_000, maxBuffer: 64 * 1024 * 1024});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout.slice(0, 4000) + result.stderr);
  }
});
