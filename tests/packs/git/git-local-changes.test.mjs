// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedRules, candidate, casesFile, gitLocalChangesPack, previous, relaxedRules, scannedRules, version} from '../../../src/packs/git/build-local-changes.mjs';
import {gitLocalChangeCases, retainedLocalChanges, withLocalChanges} from '../../../src/packs/git/local-change-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('local changes relax only Loose and Recommended of the selected Git rules', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await gitLocalChangesPack());
  const old = json('pack.yml', previous);
  const before = new Map(old.rules.map(rule => [rule.id, rule]));
  const selected = new Set([...relaxedRules, ...Object.keys(scannedRules)]);
  const added = new Set(addedRules.map(rule => rule.id));
  for (const rule of pack.rules) {
    const original = before.get(rule.id);
    if (added.has(rule.id)) {
      assert.equal(original, undefined, rule.id);
    } else if (!selected.has(rule.id)) {
      assert.deepEqual(rule, original, rule.id);
      continue;
    } else {
      assert.equal(rule.decision.strict, original.decision.strict, rule.id);
      assert.deepEqual(rule.on_unmet.decision, Object.fromEntries(Object.entries(original.decision)
        .map(([profile, decision]) => [profile, decision === 'allow' ? 'ask' : decision])), rule.id);
    }
    assert.deepEqual([rule.decision.loose, rule.decision.recommended], ['allow', 'allow'], rule.id);
    assert.deepEqual(rule.requirements.cwd, {within: {root: 'write'}}, rule.id);
  }
  // Each former token scan stays as a precondition with its earlier decision.
  const gates = pack.preconditions.filter(entry => entry.id.endsWith('-writable'));
  assert.deepEqual(gates.map(entry => entry.id), Object.keys(scannedRules).map(id => `${id}-writable`));
  for (const gate of gates) {
    const original = before.get(gate.id.replace(/-writable$/, ''));
    assert.deepEqual([gate.conditions, gate.on_unmet.decision], [original.conditions, original.decision], gate.id);
  }
  assert.deepEqual({...pack, version: old.version, rules: old.rules, preconditions: pack.preconditions.slice(0, old.preconditions.length)}, old);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/git/${version}/pack.yml`).length, 1);
});

test('retained Git fixtures change only the reviewed local-change cases', async () => {
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const changed = new Set();
  for (const name of retained) {
    const before = json(name, previous);
    const after = json(name);
    assert.deepEqual(after, withLocalChanges(structuredClone(before)), name);
    before.cases.forEach((entry, index) => {
      if (entry.expected === after.cases[index].expected) return;
      assert.deepEqual([entry.expected, after.cases[index].expected, entry.profile === 'strict'], ['ask', 'allow', false], entry.name);
      changed.add(entry.name.replace(/-(loose|recommended)$/, ''));
    });
  }
  assert.deepEqual([...retainedLocalChanges].filter(name => !changed.has(name)), []);
  assert.deepEqual(json(await casesFile()), {schema_version: 1, cases: gitLocalChangeCases});
});

test('Shield decides every retained and new Git case', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', path(name)],
      {cwd: fileURLToPath(new URL('../../..', import.meta.url)), encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  }
});
