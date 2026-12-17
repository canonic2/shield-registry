// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, githubRestWriteReasonInventory, githubRestWriteReasonPack, previous, restWriteCasesFile, restWriteReasons, version }
  from '../../../src/packs/github/build-rest-write-reasons.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubRestWriteReasonCases, restWriteRows } from '../../../src/packs/github/rest-write-reason-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const added = Object.keys(restWriteReasons);

test('GitHub REST write reasons add only the two rules and their fixtures', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await githubRestWriteReasonPack());
  const old = JSON.parse(read('pack.yml', previous));
  assert.deepEqual(pack.rules.slice(-2).map(rule => rule.id), added);
  for (const rule of pack.rules.slice(-2)) {
    assert.deepEqual(rule.decision, {loose: 'ask', recommended: 'ask', strict: 'ask'}, rule.id);
    assert.deepEqual(rule.when, [{var: 'repository', set: true}], rule.id);
    assert.doesNotMatch(rule.reason, /credentials|configuration/, rule.id);
  }
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -2)}, old);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, restWriteCasesFile]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  const inventory = JSON.parse(read('commands.json'));
  assert.deepEqual(inventory, await githubRestWriteReasonInventory());
  assert.deepEqual(inventory.commands.find(command => command.name === 'gh').rule_ids.slice(-2), added);
  assert.deepEqual(JSON.parse(read(restWriteCasesFile)), githubRestWriteReasonCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubRestWriteReasonCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function evaluate(name, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
    '--cases', path(name), ...details], {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  assert.equal(report.cases.length, JSON.parse(read(name)).cases.length);
  return report;
}

test('Shield decides the REST write cases and retains earlier GitHub decisions', {skip: !process.env.SHIELD_BINARY},
  async () => { for (const name of await caseFileNames(destination)) evaluate(name); });

test('Shield explains review submissions and branch deletions with their own reasons', {skip: !process.env.SHIELD_BINARY},
  () => {
    const expected = new Map(restWriteRows.map(([name, , , rule]) => [name, rule]));
    const report = evaluate(restWriteCasesFile, ['--details']);
    for (const row of report.cases) {
      const base = row.name.replace(/^rest-write-/, '').replace(/-(loose|recommended|strict)$/, '');
      const rule = base.startsWith('unscoped-') ? 'review-api' : expected.get(base);
      if (!rule) continue;
      // Shield reports matches on the evaluation or, in some releases, its explanation.
      const matches = (row.evaluation.explanation ?? row.evaluation).matches;
      assert.ok(Array.isArray(matches), `${row.name}: ${Object.keys(row.evaluation)}`);
      const applied = matches.filter(match => match.applied).map(match => match.rule_id);
      assert.ok(applied.includes(rule), `${row.name}: applied ${JSON.stringify(applied)}`);
      if (added.includes(rule)) assert.ok(!applied.includes('review-api'), `${row.name}: applied ${JSON.stringify(applied)}`);
    }
  });
