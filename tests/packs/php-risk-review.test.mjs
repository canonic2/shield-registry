// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, phpRiskReviewInventory, phpRiskReviewPack, previous, removedRules, retainedCases, version}
  from '../../src/packs/php/build-risk-review.mjs';
import {changedDecision, families, outsideWords, pipelineCases, riskReviewCases, stillReviewed} from '../../src/packs/php/risk-review-cases.mjs';
import {packDirectory} from '../../src/packs/shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));
const baseline = packDirectory('baseline', '0.21.20');
const family = name => name.replace(/-(loose|recommended|strict)$/, '');
const request = row => row.argv ? JSON.stringify(row.argv) : row.input.source;

test('PHP 0.1.4 allows by default and adds named risk rules to 0.1.3', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await phpRiskReviewPack());
  const old = json('pack.yml', previous);
  const kept = old.rules.filter(rule => !removedRules.includes(rule.id));
  assert.equal(kept.length, old.rules.length - removedRules.length);
  // Retained rules keep their conditions; only the catch-alls change decision.
  pack.rules.slice(0, kept.length).forEach((rule, index) => {
    const before = kept[index];
    assert.equal(rule.id, before.id);
    assert.deepEqual(rule.conditions, before.conditions, rule.id);
    if (rule.id.endsWith('-review')) {
      assert.deepEqual([rule.decision, rule.fallback], [{loose: 'allow', recommended: 'allow', strict: 'ask'}, true], rule.id);
      assert.equal(Boolean(rule.requirements), rule.id !== 'sail-review', rule.id);
    } else assert.deepEqual(rule, before, rule.id);
  });
  for (const rule of pack.rules.slice(kept.length)) assert.deepEqual(rule.decision, {loose: 'ask', recommended: 'ask', strict: 'deny'}, rule.id);
  assert.deepEqual(pack.codex_executable_prefixes, old.codex_executable_prefixes);
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await phpRiskReviewInventory());
  assert.deepEqual(inventory.commands.flatMap(command => command.rule_ids).sort(), pack.rules.map(rule => rule.id).sort());
  const validate = schemaValidator(schema);
  for (const document of [pack, riskReviewCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/php/${version}/pack.yml`).length, 1);
});

test('retained fixtures change only for reviewed requests that now run', async () => {
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  assert.deepEqual(json(await casesFile()), riskReviewCases);
  const listed = new Set();
  for (const name of retained) {
    assert.equal(read(name).toString(), await retainedCases(name), name);
    const before = json(name, previous).cases;
    const grouped = families(before);
    json(name).cases.forEach((row, index) => {
      const old = before[index];
      assert.deepEqual({...row, expected: old.expected}, old, row.name);
      const was = grouped.get(family(old.name));
      const reviewed = was.loose === 'ask' && was.recommended === 'ask' && was.strict === 'deny';
      if (stillReviewed.has(request(old)) || outsideWords.has(request(old))) {
        assert.ok(reviewed, row.name);
        listed.add(request(old));
      }
      assert.equal(row.expected, changedDecision(old, was) ?? old.expected, row.name);
      if (!reviewed) assert.equal(row.expected, old.expected, row.name);
    });
  }
  // Every listed request exists in a retained file.
  assert.deepEqual([...listed].sort(), [...stillReviewed, ...outsideWords].sort());
});

function run(cases, {withBaseline = false} = {}) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', cases,
    ...(withBaseline ? ['--with-pack', path('pack.yml', baseline)] : [])],
  {cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield decides every retained and new PHP case', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path(name)).cases.length, json(name).cases.length);
});

test('reported Composer pipelines run beside Baseline', {skip: !process.env.SHIELD_BINARY}, async t => {
  const root = mkdtempSync(join(tmpdir(), 'shield-php-pipelines-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const cases = join(root, 'cases.json');
  writeFileSync(cases, JSON.stringify(pipelineCases));
  assert.equal(run(cases, {withBaseline: true}).cases.length, pipelineCases.cases.length);
});
