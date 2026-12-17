// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { destination, githubRunRerunRelease, previous, retainedRerunCases, rerunCasesFile, updatedCaseFiles } from '../../../src/packs/github/build-run-rerun.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubRunRerunCases } from '../../../src/packs/github/run-rerun-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const bytes = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(bytes(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub rerun release adds one scoped operation and preserves the previous fixtures', async () => {
  const {pack, commands} = await githubRunRerunRelease();
  assert.deepEqual(json('pack.yml'), pack);
  assert.deepEqual(json('commands.json'), commands);
  assert.deepEqual(json(rerunCasesFile), githubRunRerunCases);

  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, rerunCasesFile]);
  for (const name of ['LICENSE', ...retained.filter(name => !updatedCaseFiles.includes(name))]) {
    assert.deepEqual(bytes(name), bytes(name, previous), name);
  }
  for (const name of updatedCaseFiles) assert.deepEqual(json(name), await retainedRerunCases(name));
  const old = json('pack.yml', previous);
  const restored = structuredClone(pack);
  restored.version = old.version;
  restored.rules = restored.rules.filter(rule => rule.id !== 'run-rerun');
  restored.preconditions = restored.preconditions.filter(gate => gate.id !== 'cli-run-rerun-scope');
  const scope = restored.preconditions.find(gate => gate.id === 'cli-scope');
  const route = scope.requires_any.find(({arguments: args}) =>
    args.kind === 'prefix' && args.values[0] === 'run' && args.values[1]?.one_of?.includes('rerun'));
  route.arguments.values[1].one_of = route.arguments.values[1].one_of.filter(verb => verb !== 'rerun');
  assert.deepEqual(restored, old);

  const validate = schemaValidator(schema);
  for (const document of [pack, githubRunRerunCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  assert.ok(json('../../../release.json', import.meta.url).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield enforces rerun profiles and repository scope', {skip: !process.env.SHIELD_BINARY}, async () => {
  const fixtures = await caseFileNames(destination);
  const checks = [...fixtures.map(name => [name, null]), [rerunCasesFile, '0.21.5'], [rerunCasesFile, '0.21.9']];
  for (const [name, baseline] of checks) {
    const companions = baseline ? ['--with-pack', path(`../../../packs/canonic/baseline/${baseline}/pack.yml`, import.meta.url)] : [];
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', path('pack.yml'), '--cases', path(name), ...companions],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 32 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, `${name} with ${baseline ?? 'no companion'}: ${result.stderr}${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}`);
    assert.equal(report.cases.length, json(name).cases.length);
  }
});
