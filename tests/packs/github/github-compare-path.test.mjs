// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compareCasesFile, destination, githubComparePathCases, githubComparePathPack, previous } from '../../../src/packs/github/build-compare-path.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub compare-path release changes only the REST path gate', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubComparePathPack());
  const old = json('pack.yml', previous);
  const before = old.preconditions.find(gate => gate.id === 'cli-api-path');
  const after = pack.preconditions.find(gate => gate.id === 'cli-api-path');
  const operand = gate => gate.requires_any[0].arguments.operands.match;
  assert.notEqual(operand(before).regex, operand(after).regex);
  const restored = structuredClone(pack);
  operand(restored.preconditions.find(gate => gate.id === after.id)).regex = operand(before).regex;
  assert.deepEqual({ ...restored, version: old.version }, old);

  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, compareCasesFile]);
  for (const name of [...retained, 'LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(compareCasesFile), githubComparePathCases());
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', compareCasesFile]) {
    assert.equal(validate(json(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  assert.ok(json('../../../release.json', import.meta.url).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield allows scoped compare reads and preserves REST safety checks', { skip: !process.env.SHIELD_BINARY }, async () => {
  const baseline = path('../../../packs/canonic/baseline/0.21.8/pack.yml', import.meta.url);
  const fixtures = await caseFileNames(destination);
  const runs = [...fixtures.map(name => [name, []]), [compareCasesFile, ['--with-pack', baseline]]];
  for (const [name, companions] of runs) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', path('pack.yml'), '--cases', path(name), ...companions],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, json(name).cases.length);
  }
});
