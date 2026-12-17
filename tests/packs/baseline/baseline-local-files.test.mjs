// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, localFilesInventory, localFilesPack, previous, version} from '../../../src/packs/baseline/build-local-files.mjs';
import {casesFor, localFileCases, projectRows} from '../../../src/packs/baseline/local-file-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Baseline local files changes only the tar archive rules and adds gzip and mktemp', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await localFilesPack());
  const old = json('pack.yml', previous);
  const touched = /^(?:archive-tar-(?:create|list)(?:-long)?|read-gzip-(?:stdout|inspect)|stdin-gzip|read-gzcat|stdin-gzcat|write-mktemp)$/;
  const rest = rules => rules.filter(rule => !touched.test(rule.id));
  assert.deepEqual({...pack, version: old.version, rules: rest(pack.rules)}, {...old, rules: rest(old.rules)});
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, old.rules.length + 8);
  assert.deepEqual(json('commands.json'), await localFilesInventory());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), localFileCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, localFileCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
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

test('Shield retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse())
    assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('Shield checks archives, gzip files and templates in a project', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-baseline-files-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  for (const name of ['acme.tar', 'acme.gz', 'src/acme.gz', 'src/first.txt', '.ssh/acme.gz', '.ssh/acme.tar', '.git/config']) {
    mkdirSync(dirname(join(root, name)), {recursive: true});
    writeFileSync(join(root, name), 'acme\n');
  }
  const cases = join(root, 'cases.json');
  writeFileSync(cases, JSON.stringify(casesFor(projectRows)));
  assert.equal(run(path('pack.yml'), cases, root).cases.length, projectRows.length * 3);
  // 0.21.17 denied the reported forms.
  const rows = projectRows.filter(([name]) => ['tar-list-long', 'gzip-expand', 'mktemp-folder'].includes(name))
    .map(([name, argv]) => [name, argv, ['deny', 'deny', 'deny']]);
  writeFileSync(cases, JSON.stringify(casesFor(rows)));
  assert.equal(run(path('pack.yml', previous), cases, root).cases.length, 9);
});
