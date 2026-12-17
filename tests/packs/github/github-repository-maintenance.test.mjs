// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, githubRepositoryMaintenanceInventory, githubRepositoryMaintenancePack, previous, retainedCases, version}
  from '../../../src/packs/github/build-repository-maintenance.mjs';
import {githubRepositoryMaintenanceCases} from '../../../src/packs/github/repository-maintenance-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('GitHub repository maintenance adds rules and keeps the decisions of 0.11.25', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubRepositoryMaintenancePack());
  const old = json('pack.yml', previous);
  const before = new Map(old.rules.map(rule => [rule.id, rule]));
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, pack.rules.length);
  assert.equal(new Set(pack.preconditions.map(gate => gate.id)).size, pack.preconditions.length);
  // Retained rules differ only in four reasons and the Accept header.
  for (const rule of pack.rules.slice(0, old.rules.length)) {
    const {reason, conditions, ...rest} = rule;
    const {reason: oldReason, conditions: oldConditions, ...oldRest} = before.get(rule.id);
    assert.deepEqual(rest, oldRest);
    if (rule.id !== 'repository-rest-read-0') assert.deepEqual(conditions, oldConditions, rule.id);
    if (!/^issue-pr-(?:create|change)/.test(rule.id)) assert.equal(reason, oldReason, rule.id);
  }
  assert.deepEqual(json('commands.json'), await githubRepositoryMaintenanceInventory());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  for (const name of retained) assert.equal(String(read(name)), await retainedCases(name), name);
  assert.deepEqual(json(await casesFile()), githubRepositoryMaintenanceCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubRepositoryMaintenanceCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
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

test('Shield decides the new forms and retains earlier GitHub decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('The reported requests were refused or reviewed by 0.11.25', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = mkdtempSync(join(tmpdir(), 'shield-github-maintenance-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const reported = {'search-code': 'deny', 'accept-raw': 'ask', transfer: 'deny', 'label-color': 'deny', 'label-path-space': 'deny'};
  const cases = Object.entries(reported).map(([name, expected]) => ({expected, row: githubRepositoryMaintenanceCases.cases
    .find(row => row.name === `maintenance-scoped-${name}-recommended`)})).map(({row, expected}) => ({...row, expected}));
  const file = join(temporary, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
  run(path('pack.yml', previous), file);
});
