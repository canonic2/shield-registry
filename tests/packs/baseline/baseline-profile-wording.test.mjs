import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {caseFiles, checksumRules, directory, envRules, fallbackRule, guide, previous, profileWordingPack, version}
  from '../../../src/packs/baseline/build-profile-wording.mjs';
import {checksumCases} from '../../../src/packs/baseline/checksum-cases.mjs';
import {envCases} from '../../../src/packs/baseline/env-cases.mjs';
import {resolvedUrlCase, resolvedUrlDecision} from '../../../src/packs/baseline/resolved-url-case.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselineFixtures} from '../../../test-support/published-baseline-fixtures.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Baseline changes only explanatory text and the checksum file checks, and adds env rules', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await profileWordingPack());
  assert.equal(pack.version, version);
  assert.equal(read('README.md'), guide());
  const policy = document => ({...document, version: null,
    rules: document.rules.map(({reason, guidance, ...rule}) => rule)});
  const restored = structuredClone(pack);
  assert.deepEqual(restored.rules.splice(old.rules.length), envRules);
  for (const id of checksumRules) {
    const operands = restored.rules.find(rule => rule.id === id).conditions.argument_paths.operands;
    assert.equal(operands.kind, undefined);
    assert.deepEqual(operands.path.within, {root: 'read'});
    operands.kind = 'file';
  }
  assert.deepEqual(policy(restored), policy(old));
  const changed = restored.rules.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index]));
  for (const rule of changed) {
    const before = old.rules.find(({id}) => id === rule.id);
    assert.match(JSON.stringify([before.reason, before.guidance]), /\bStrict\b/, rule.id);
  }
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
});

test('Baseline names no removed profile, and Allow rules leave the explanation to Shield', () => {
  const pack = json('pack.yml');
  assert.doesNotMatch(read('pack.yml'), /\b(?:Strict|Loose|Recommended)\b/);
  assert.equal(pack.rules.find(rule => rule.id === fallbackRule).decision, 'allow');
  assert.deepEqual(pack.rules.filter(rule => rule.decision === 'allow' && rule.guidance).map(rule => rule.id), []);
});

test('Baseline keeps every 0.21.24 fixture but one decision and adds the checksum and env cases', async () => {
  const names = await caseFileNames(directory);
  const retained = await caseFileNames(previous);
  assert.deepEqual(names.slice(0, -2), retained);
  assert.deepEqual((await caseFiles()).map(([name]) => name), names);
  assert.deepEqual(json(names.at(-2)), checksumCases);
  assert.deepEqual(json(names.at(-1)), envCases);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(read(name), read(name, previous), name);
  const rows = root => retained.flatMap(name => json(name, root).cases);
  const before = rows(previous);
  const changed = rows(directory).filter((row, index) => JSON.stringify(row) !== JSON.stringify(before[index]));
  assert.equal(rows(directory).length, before.length);
  assert.deepEqual(changed, before.filter(({name}) => name === resolvedUrlCase)
    .map(row => ({...row, expected: resolvedUrlDecision})));
  assert.equal(changed.length, 1);
});

test('The release lists this Baseline version once', () => {
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('Shield admits the pack and retains every Baseline decision', {skip: !process.env.SHIELD_BINARY}, async t => {
  const admitted = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path('pack.yml')],
    {encoding: 'utf8', timeout: 60_000});
  assert.equal(admitted.status, 0, admitted.stdout + admitted.stderr);
  for (const name of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY,
      ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', baselineFixtures(t, path(name))],
      {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
    assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
  }
});
