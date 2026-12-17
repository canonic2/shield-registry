// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {baselineTarPrefixesPack, directory, previous, version} from '../../../src/packs/baseline/build-tar-prefixes.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));
const tarNames = ['tar', '/bin/tar', '/usr/bin/tar', 'gtar', '/bin/gtar', '/usr/bin/gtar', 'bsdtar', '/bin/bsdtar', '/usr/bin/bsdtar'];

test('Baseline adds tar executable prefixes and retains every policy and fixture', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await baselineTarPrefixesPack());
  assert.deepEqual({...pack, version: old.version, codex_executable_prefixes: old.codex_executable_prefixes,
    capabilities: old.capabilities, engines: old.engines}, old);
  assert.deepEqual(pack.capabilities, [...old.capabilities, 'codex-executable-prefixes-v2'].sort());
  assert.equal(pack.engines.shield, '>=0.85.0, <1.0.0');
  const expected = [...new Set([...json('commands.json', previous).commands.map(command => command.name), 'rsync.exe', 'shield.exe'])].sort();
  assert.deepEqual(pack.codex_executable_prefixes.map(([name]) => name).sort(), expected);
  for (const name of ['tar', 'gtar', 'bsdtar']) assert.ok(pack.codex_executable_prefixes.some(prefix => prefix[0] === name));
  // Basename prefixes cover the three tool identities. Their absolute spellings
  // keep their policy decisions, but are not valid executable-prefix entries.
  assert.deepEqual(pack.rules.find(rule => rule.id === 'archive-tar-create').conditions.executable.one_of, tarNames);
  assert.deepEqual(await caseFileNames(directory), await caseFileNames(previous));
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) assert.equal(read(name), read(name, previous), name);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

function run(pack, cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failures = report.cases?.filter(row => !row.passed);
  assert.equal(result.status, 0, JSON.stringify(failures ?? report) + result.stderr);
}

test('tar prefixes preserve creation, extraction review and protected-path decisions', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-tar-prefix-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const folder = 'tests/integration/browser/investigation';
  mkdirSync(join(root, folder), {recursive: true});
  mkdirSync(join(root, '.ssh'));
  writeFileSync(join(root, '.ssh/key'), 'test');
  writeFileSync(join(root, 'archive.tgz'), 'test');
  const members = Array.from({length: 35}, (_, i) => `${folder}/example_${i}.rs`);
  for (const name of members) writeFileSync(join(root, name), '');
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const commands = tarNames.flatMap(executable => [
    ['create-many', [executable, '-czf', join(root, 'output.tgz'), '--exclude', '.env*', ...members], 'allow'],
    ['extract', [executable, '-xzf', 'archive.tgz'], 'ask'],
    ['outside-output', [executable, '-czf', '/outside/output.tgz', members[0]], 'deny'],
    ['protected-input', [executable, '-czf', 'output.tgz', '.ssh/key'], 'deny'],
    ['external-program', [executable, '-I', 'other-compressor', '-cf', 'output.tar', members[0]], 'deny'],
  ]);
  const cases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => commands.map(([name, argv, expected], i) => ({
    name: `tar-prefix-${name}-${i}-${profile}`, profile, expected,
    input: {kind: 'shell', source: argv.map(quote).join(' '), dialect: 'bash', dialect_version: null, original_input: {}},
  })))};
  const file = join(root, 'cases.json');
  writeFileSync(file, JSON.stringify(cases));
  // A prefix changes the host handoff, never the policy decision.
  for (const release of [directory, previous]) run(path('pack.yml', release), file, root);
});

test('Shield admits the tar prefixes and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(directory)) run(path('pack.yml'), path(name));
});
