// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, guide, hubReportPathsPack, previous, reportPathCaseFile, reportPreconditionIds, version} from '../../../src/packs/hub/build-report-paths.mjs';
import {projectCases, reportPathCases} from '../../../src/packs/hub/report-path-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Hub report paths add two preconditions and keep the rest of 0.1.29', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await hubReportPathsPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.preconditions.slice(-2).map(entry => entry.id), reportPreconditionIds);
  assert.deepEqual(pack.codex_executable_prefixes, [['hub'], ['hub.exe']]);
  assert.deepEqual({...pack, version: old.version, preconditions: pack.preconditions.slice(0, -2), codex_executable_prefixes: old.codex_executable_prefixes}, old);
  assert.equal(read('README.md').toString(), guide);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await reportPathCaseFile()]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await reportPathCaseFile()), reportPathCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, reportPathCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/hub/${version}/pack.yml`).length, 1);
});

function shield(args, cwd = fileURLToPath(new URL('../../..', import.meta.url))) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
    {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  return {status: result.status, report, details: JSON.stringify(failed ?? report, null, 1) + result.stderr};
}

test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const validated = shield(['validate', '--pack', path('pack.yml')]);
  assert.equal(validated.status, 0, validated.details);
  for (const name of await caseFileNames(directory)) {
    const {status, report, details} = shield(['test-pack', '--pack', path('pack.yml'), '--cases', path(name)]);
    assert.equal(status, 0, `${name}: ${details}`);
    assert.equal(report.cases.length, json(name).cases.length, name);
  }
});

test('Shield checks absolute, protected and linked report projects', {skip: !process.env.SHIELD_BINARY}, t => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'hub-report-paths-')));
  t.after(() => rmSync(base, {recursive: true, force: true}));
  const root = join(base, 'project');
  for (const folder of ['project/app', 'project/.git', 'other']) mkdirSync(join(base, folder), {recursive: true});
  symlinkSync(join(base, 'other'), join(root, 'elsewhere'));
  const cases = join(base, 'cases.json');
  writeFileSync(cases, JSON.stringify(projectCases(root)));
  const {status, details} = shield(['test-pack', '--pack', path('pack.yml'), '--cases', cases], root);
  assert.equal(status, 0, details);
});

test('0.1.29 allowed the outside projects this version asks about', {skip: !process.env.SHIELD_BINARY}, t => {
  const base = mkdtempSync(join(tmpdir(), 'hub-report-paths-'));
  t.after(() => rmSync(base, {recursive: true, force: true}));
  const cases = join(base, 'cases.json');
  const outside = reportPathCases.cases.filter(row => /outside/.test(row.name) && row.profile === 'recommended')
    .map(row => ({...row, expected: 'allow'}));
  assert.equal(outside.length, 12);
  writeFileSync(cases, JSON.stringify({schema_version: 1, cases: outside}));
  const {status, details} = shield(['test-pack', '--pack', path('pack.yml', previous), '--cases', cases]);
  assert.equal(status, 0, details);
});
