// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, gateShortProjectOnly, gateShortProjectPack, previous, version} from '../../../src/packs/gate/build-short-project.mjs';
import {retainedLocalChanges, withLocalChanges} from '../../../src/packs/gate/local-change-cases.mjs';
import {localChangeCli, localChangeMcp} from '../../../src/packs/gate/local-changes.mjs';
import {gateShortProjectCases} from '../../../src/packs/gate/short-project-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');

// Undo the candidate's `-C` additions to compare the rest with 0.2.23.
function withoutShort(node) {
  if (Array.isArray(node)) return node.filter(value => value !== '-C').map(withoutShort);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== '-C').map(([key, value]) => [key, withoutShort(value)]));
}

test('the -C step only adds the leading selector to 0.2.23', async () => {
  const pack = await gateShortProjectOnly();
  const base = JSON.parse(await read('pack.yml', previous));
  const twins = pack.preconditions.filter(entry => entry.id.endsWith('-short'));
  assert.ok(twins.length > 0);
  for (const twin of twins) assert.deepEqual(twin.conditions.arguments.require_all.filter(name => name === '-C'), ['-C'], twin.id);
  // Grammars that already took `-C` after the operation keep it there.
  const restored = withoutShort({...pack, preconditions: pack.preconditions.filter(entry => !twins.includes(entry))});
  assert.deepEqual({...restored, version: base.version}, withoutShort(base));
});

test('local changes relax only Loose and Recommended of the selected rules', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const before = new Map((await gateShortProjectOnly()).rules.map(rule => [rule.id, rule]));
  assert.deepEqual(pack, await gateShortProjectPack());
  assert.deepEqual(pack.preconditions, (await gateShortProjectOnly()).preconditions);
  const selected = new Set([...Object.keys(localChangeCli), ...localChangeMcp]);
  for (const rule of pack.rules) {
    const original = before.get(rule.id) ?? before.get(rule.id.replace(/-explicit-project$/, ''));
    assert.ok(original, rule.id);
    // Strict never changes, and a failed folder check never allows.
    assert.equal(rule.decision.strict, original.decision.strict, rule.id);
    if (rule.on_unmet) assert.ok(!Object.values(rule.on_unmet.decision).includes('allow'), rule.id);
    if (!selected.has(rule.id) && !rule.id.endsWith('-explicit-project')) {
      if (!['worktree-remove-confirm', 'worktree-remove-branch'].includes(rule.id)) assert.deepEqual(rule, original, rule.id);
      continue;
    }
    assert.equal(rule.decision.loose, 'allow', rule.id);
    assert.equal(rule.decision.recommended, 'allow', rule.id);
  }
});

test('retained fixtures change only the reviewed local-change cases', async () => {
  const retained = await caseFileNames(previous);
  const added = `cases-${retained.length + 1}.json`;
  assert.deepEqual(await caseFileNames(directory), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(await read(name), await read(name, previous), name);
  const changed = new Set();
  for (const name of retained) {
    const before = JSON.parse(await read(name, previous));
    const after = JSON.parse(await read(name));
    assert.deepEqual(after, withLocalChanges(structuredClone(before)), name);
    before.cases.forEach((entry, index) => {
      if (entry.expected === after.cases[index].expected) return;
      assert.deepEqual([entry.expected, after.cases[index].expected, entry.profile === 'strict'], ['ask', 'allow', false], entry.name);
      changed.add(entry.name.replace(/-(loose|recommended)$/, ''));
    });
  }
  // Every reviewed name still selects a retained case.
  assert.deepEqual([...retainedLocalChanges].filter(name => !changed.has(name)), []);
  assert.deepEqual(JSON.parse(await read(added)), gateShortProjectCases);
  const validate = schemaValidator(schema);
  for (const document of [JSON.parse(await read('pack.yml')), gateShortProjectCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/gate/${version}/pack.yml`).length, 1);
});

test('Shield decides every retained and new case', {skip: !process.env.SHIELD_BINARY}, async () => {
  const path = name => fileURLToPath(new URL(name, directory));
  for (const file of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', path(file)],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
    assert.ifError(result.error);
    const failed = JSON.parse(result.stdout || '{}').cases?.filter(row => !row.passed);
    assert.equal(result.status, 0, `${file}: ${JSON.stringify(failed) ?? result.stdout}${result.stderr}`);
  }
});
