// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {casesFile, directory, nodeAbsoluteScriptsInventory, nodeAbsoluteScriptsPack, previous, version} from '../../../src/packs/node/build-absolute-scripts.mjs';
import {absoluteScriptCases, casesFor, projectRows} from '../../../src/packs/node/absolute-script-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Node absolute scripts extends project-script rules and retains published fixtures', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await nodeAbsoluteScriptsPack());
  const rest = rules => rules.filter(rule => !['node-project-script', 'node-trusted-project-script'].includes(rule.id));
  const {codex_executable_prefixes, ...policy} = pack;
  assert.deepEqual(codex_executable_prefixes.map(([name]) => name).sort(), json('commands.json', previous).commands.map(command => command.name).sort());
  assert.equal(pack.capabilities.includes('codex-executable-prefixes-v1'), true);
  assert.deepEqual({...policy, version: old.version, capabilities: old.capabilities, engines: old.engines, rules: rest(pack.rules)},
    {...old, rules: rest(old.rules)});
  assert.deepEqual(json('commands.json'), await nodeAbsoluteScriptsInventory());
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    assert.equal(read(name), read(name, previous), name);
  assert.deepEqual(await caseFileNames(directory), [...await caseFileNames(previous), await casesFile()]);
  assert.deepEqual(json(await casesFile()), absoluteScriptCases);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  assert.equal(validate(absoluteScriptCases), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function run(pack, cases, cwd, withBaseline = false) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases,
    ...(withBaseline ? ['--with-pack', path('pack.yml', new URL('../../../packs/canonic/baseline/0.21.18/', import.meta.url))] : [])],
  {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
}

test('Shield checks the script, preserves its arguments, and reviews escaped paths', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'shield-node-absolute-')));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const root = join(temporary, 'project');
  const outside = join(temporary, 'outside');
  mkdirSync(join(root, 'tools'), {recursive: true});
  mkdirSync(outside);
  for (const name of [join(root, 'tools/check.mjs'), join(root, 'tools/check space.mjs'), join(outside, 'check.mjs')]) writeFileSync(name, '');
  symlinkSync(join(outside, 'check.mjs'), join(root, 'tools/link.mjs'));
  const cases = join(temporary, 'cases.json');
  writeFileSync(cases, JSON.stringify(casesFor(projectRows(root, outside))));
  for (const withBaseline of [false, true]) run(path('pack.yml'), cases, root, withBaseline);
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const shellCases = casesFor(projectRows(root, outside));
  shellCases.cases = shellCases.cases.map(({argv, ...row}) => ({...row,
    input: {kind: 'shell', source: argv.map(quote).join(' '), dialect: 'bash', dialect_version: null, original_input: {}}}));
  for (const profile of ['loose', 'recommended', 'strict']) for (const [name, source] of [
    ['startup', `NODE_OPTIONS=--require=/outside/preload.mjs node ${quote(`${root}/tools/check.mjs`)} status`],
    ['missing', `node ${quote(`${root}/tools/missing.mjs`)} status`],
  ]) shellCases.cases.push({name: `absolute-shell-${name}-${profile}`, profile, expected: 'ask',
    input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {}}});
  writeFileSync(cases, JSON.stringify(shellCases));
  for (const withBaseline of [false, true]) run(path('pack.yml'), cases, root, withBaseline);
  // Establish the reported regression independently against the old artifact.
  writeFileSync(cases, JSON.stringify(casesFor([
    ['reported-old', ['node', `${root}/tools/check.mjs`, 'status'], ['ask', 'ask', 'ask']],
  ])));
  run(path('pack.yml', previous), cases, root);
});

test('Shield retains earlier Node decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(directory)) run(path('pack.yml'), path(name));
});
