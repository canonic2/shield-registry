// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, previous, rustRegistryReadsInventory, rustRegistryReadsPack, version}
  from '../../../src/packs/rust/build-registry-reads.mjs';
import {registryReadCases} from '../../../src/packs/rust/registry-read-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Rust registry reads changes only the registry reads and credential scans of 0.2.12', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await rustRegistryReadsPack());
  const old = json('pack.yml', previous);
  const changed = id => /cargo-(?:registry-read|credentials(?:-registry)?)$/.test(id);
  const rest = rules => rules.filter(rule => !changed(rule.id));
  assert.deepEqual({...pack, version: old.version, rules: rest(pack.rules)},
    {...old, capabilities: [...old.capabilities, 'negated-selectors-v1'].sort(), rules: rest(old.rules)});
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, old.rules.length + 6);
  assert.deepEqual(json('commands.json'), await rustRegistryReadsInventory());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), registryReadCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, registryReadCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/rust/${version}/pack.yml`).length, 1);
});

function run(pack, cases) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield decides registry reads and retains earlier Rust decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('The reported lookups asked in 0.2.12', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = mkdtempSync(join(tmpdir(), 'shield-rust-registry-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const file = join(temporary, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: registryReadCases.cases
    .filter(row => /-(?:search|info)-recommended$/.test(row.name)).map(row => ({...row, expected: 'ask'}))}));
  assert.equal(run(path('pack.yml', previous), file).cases.length, 2);
});
