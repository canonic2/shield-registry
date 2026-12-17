// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {baselineFindFollowLinksPack, directory, fallbackDecisions, interpreters, newCaseFile, previous, retainedCases, shield, version} from '../../../src/packs/baseline/build-find-follow-links.mjs';
import {changedDecision, changedFamilies, fallbackCases} from '../../../src/packs/baseline/fallback-cases.mjs';
import {findFollowLinkCases} from '../../../src/packs/baseline/find-follow-link-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));
const actions = pack => pack.rules.find(rule => rule.id === 'review-find-actions');

test('Baseline drops link options from the find action review and retains everything else', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await baselineFindFollowLinksPack());
  assert.equal(pack.engines.shield, shield);
  const tokens = actions(pack).conditions.arguments.any_of;
  for (const token of ['-exec', '-execdir', '-ok', '-okdir', '-delete', '-fls']) assert.ok(tokens.includes(token), token);
  assert.ok(!tokens.includes('-follow'));
  assert.ok(!tokens.some(token => token.regex?.includes('[HL]')));
  // Only Shield's operator fallback denies; each changed fallback was a deny.
  for (const rule of pack.rules.filter(candidate => candidate.fallback && candidate.id !== 'shield-unlisted'))
    assert.notEqual(rule.decision, 'deny', rule.id);
  for (const id of Object.keys(fallbackDecisions)) assert.equal(old.rules.find(rule => rule.id === id).decision, 'deny', id);
  const added = ['shield-unlisted', 'review-unparsed-known'];
  assert.deepEqual(pack.rules.filter(rule => !old.rules.some(before => before.id === rule.id)).map(rule => rule.id), added);
  // Otherwise only the action rule's tokens and message, the version and Shield range change.
  const restored = structuredClone({...pack, rules: pack.rules.filter(rule => !added.includes(rule.id))});
  actions(restored).conditions.arguments.any_of = actions(old).conditions.arguments.any_of;
  actions(restored).guidance.message = actions(old).guidance.message;
  for (const rule of restored.rules.filter(candidate => Object.hasOwn(fallbackDecisions, candidate.id))) {
    const before = old.rules.find(candidate => candidate.id === rule.id);
    Object.assign(rule, {decision: before.decision, reason: before.reason, guidance: before.guidance});
  }
  // The interpreters the review names gain Codex prefixes, appended in order.
  assert.deepEqual(restored.codex_executable_prefixes, [...old.codex_executable_prefixes, ...interpreters.map(name => [name])]);
  assert.deepEqual({...restored, version: old.version, engines: old.engines,
    codex_executable_prefixes: old.codex_executable_prefixes}, old);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await newCaseFile()]);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(read(name), read(name, previous), name);
  // Every reviewed family names retained Deny rows, and only those rows change.
  const changed = new Set();
  for (const name of retained) {
    assert.equal(read(name), await retainedCases(name), name);
    const before = json(name, previous).cases;
    json(name).cases.forEach((row, index) => {
      if (row.expected === before[index].expected) return;
      assert.equal(row.expected, changedDecision(before[index]), row.name);
      changed.add(row.name.replace(/-(loose|recommended|strict)$/, ''));
    });
  }
  assert.deepEqual([...changed].sort(), [...changedFamilies].sort());
  assert.deepEqual(json(await newCaseFile()).cases, [...findFollowLinkCases(), ...fallbackCases()]);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

function run(pack, cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failures = report.cases?.filter(row => !row.passed);
  assert.equal(result.status, 0, JSON.stringify(failures ?? report) + result.stderr);
}

test('link-following find walks list approved folders and keep their boundaries', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-find-links-')));
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'shield-find-outside-')));
  t.after(() => {
    rmSync(root, {recursive: true, force: true});
    rmSync(outside, {recursive: true, force: true});
  });
  mkdirSync(join(root, 'docs/nested'), {recursive: true});
  writeFileSync(join(root, 'docs/nested/rules.pro'), '-keep class com.example.Acme');
  mkdirSync(join(root, '.ssh'));
  writeFileSync(join(root, '.ssh/id_ed25519'), 'test');
  symlinkSync(outside, join(root, 'outside-link'));
  const linked = ['loose', 'recommended', 'strict'].map(profile => ({
    name: `find-links-outside-link-${profile}`, profile, argv: ['find', '-L', 'outside-link', '-name', '*.md'], expected: 'deny',
  }));
  // With no start folder, find walks the working folder. From this project's
  // root that walk reaches .ssh and the outside link, so it is refused; from
  // docs, which holds neither, it lists without asking.
  const cwdWalk = row => row.name.startsWith('find-links-logical-cwd-');
  const fromRoot = findFollowLinkCases().map(row => cwdWalk(row) ? {...row, expected: 'deny'} : row);
  const file = join(root, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: [...fromRoot, ...linked]}));
  run(path('pack.yml'), file, root);
  const docsFile = join(root, 'docs-cases.json');
  writeFileSync(docsFile, JSON.stringify({schema_version: 1, cases: findFollowLinkCases().filter(cwdWalk)}));
  run(path('pack.yml'), docsFile, join(root, 'docs'));
});

test('Shield admits the pack and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(directory)) run(path('pack.yml'), path(name));
});
