// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, gitNoIndexCheckPack, message, previous, version} from '../../../src/packs/git/build-no-index-check.mjs';
import {casesFor, noIndexCheckCases, projectRows} from '../../../src/packs/git/no-index-check-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Git no-index check changes only the no-index gates of 0.13.6', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await gitNoIndexCheckPack());
  const old = json('pack.yml', previous);
  const rest = gates => gates.filter(gate => !gate.id.startsWith('no-index-stat-files-'));
  assert.deepEqual({...pack, version: old.version, preconditions: rest(pack.preconditions)}, {...old, preconditions: rest(old.preconditions)});
  assert.ok(message.length <= 512);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), noIndexCheckCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, noIndexCheckCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/git/${version}/pack.yml`).length, 1);
});

function run(pack, cases, cwd = fileURLToPath(new URL('../../..', import.meta.url))) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield retains earlier Git decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('Shield checks the compared files in a project', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-git-no-index-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  mkdirSync(join(root, 'src'));
  for (const name of ['src/old.txt', 'src/new.txt', '.env']) writeFileSync(join(root, name), 'acme\n');
  const cases = join(root, 'cases.json');
  const write = document => writeFileSync(cases, JSON.stringify(document));
  write(casesFor(projectRows));
  assert.equal(run(path('pack.yml'), cases, root).cases.length, projectRows.length * 3);
  // The reported command asked in 0.13.6.
  write({schema_version: 1, cases: casesFor(projectRows).cases.filter(row => /-(?:new-file|pair)-recommended$/.test(row.name))
    .map(row => ({...row, expected: 'ask'}))});
  assert.equal(run(path('pack.yml', previous), cases, root).cases.length, 2);
});
