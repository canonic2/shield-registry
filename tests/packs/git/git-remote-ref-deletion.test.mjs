// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fullObjectId, gateStashRevision, gitRemoteRefDeletionFixtureCases, gitRemoteRefDeletionPack,
  refHistoryReasons, remoteRefDeletionRevision, remoteTrackingRef} from '../../../src/packs/git/build-allow-by-default.mjs';
import {caseFileNames, splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(remoteRefDeletionRevision);
const previous = directory(gateStashRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));
const added = ['delete-remote-tracking-ref', 'delete-remote-tracking-ref-flags-reversed'];

test('Git remote-tracking ref deletion adds two exact rules and corrects three reasons', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitRemoteRefDeletionPack());
  const old = read(previous, 'pack.yml');
  assert.deepEqual(pack.rules.slice(-2).map(rule => rule.id), added);
  // delete-ref becomes one precondition per leading form with its decision.
  const deleteRef = old.rules.find(entry => entry.id === 'delete-ref');
  assert.equal(pack.rules.some(entry => entry.id === 'delete-ref'), false);
  const gates = pack.preconditions.slice(old.preconditions.length);
  assert.deepEqual(pack.preconditions.slice(0, old.preconditions.length), old.preconditions);
  assert.ok(gates.length > 0 && gates.every(gate => gate.id.startsWith('ref-deletion-')));
  for (const gate of gates) {
    assert.deepEqual(gate.on_unmet, {decision: deleteRef.decision, message: refHistoryReasons['delete-ref']});
    assert.deepEqual(gate.conditions.arguments.any_of, deleteRef.conditions.arguments.any_of);
    assert.equal(gate.requires_any.length, 2);
  }
  const restored = pack.rules.slice(0, -2).map(rule => rule.id in refHistoryReasons
    ? {...rule, reason: old.rules.find(entry => entry.id === rule.id).reason} : rule);
  assert.deepEqual({...pack, version: old.version, preconditions: old.preconditions, rules: restored},
    {...old, rules: old.rules.filter(entry => entry !== deleteRef)});
  for (const [id, reason] of Object.entries(refHistoryReasons)) {
    assert.doesNotMatch(reason, /uncommitted/);
    const rule = pack.rules.find(entry => entry.id === id);
    if (!rule) continue;
    assert.equal(rule.reason, reason);
    assert.deepEqual(rule.decision, old.rules.find(entry => entry.id === id).decision, id);
  }
  for (const rule of pack.rules.slice(-2)) {
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
    assert.deepEqual(rule.conditions.arguments.rest, {kind: 'none'});
    assert.ok(rule.conditions.arguments.prefix.includes('--no-deref'), rule.id);
  }
  // The patterns themselves, independently of Shield: full matches only.
  const ref = new RegExp(`^(?:${remoteTrackingRef})$`);
  for (const value of ['refs/remotes/origin/feature-x', 'refs/remotes/origin/fix/issue-61', 'refs/remotes/up_stream/v1.2'])
    assert.ok(ref.test(value), value);
  for (const value of ['refs/remotes/origin', 'refs/heads/main', 'refs/remotes/origin/../../heads/main',
    'refs/remotes/origin/.hidden', 'refs/remotes//x', 'refs/remotes/origin/x/'])
    assert.ok(!ref.test(value), value);
  const objectId = new RegExp(`^(?:${fullObjectId})$`);
  assert.ok(objectId.test('a'.repeat(40)) && objectId.test('a'.repeat(64)));
  assert.ok(!objectId.test('a'.repeat(41)) && !objectId.test('A'.repeat(40)) && !objectId.test('a'.repeat(7)));
  const all = gitRemoteRefDeletionFixtureCases();
  const fixtures = splitCaseFiles({schema_version: 1, cases: all});
  assert.deepEqual(await caseFileNames(current), fixtures.map(([file]) => file));
  for (const [file, document] of fixtures)
    assert.equal(readFileSync(new URL(file, current), 'utf8'), JSON.stringify(document, null, 2) + '\n', file);
  const previousCases = (await caseFileNames(previous)).flatMap(file => read(previous, file).cases);
  assert.deepEqual(all.slice(0, previousCases.length), previousCases);
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...fixtures.map(([, document]) => document)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${remoteRefDeletionRevision}/pack.yml`).length, 1);
});

function evaluate(file, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', new URL(file, current).pathname, ...details],
  {cwd: new URL('../../..', import.meta.url).pathname, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  return report;
}

test('Production Shield decides ref deletions and the retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    const files = await caseFileNames(current);
    for (const file of files) evaluate(file);
    // Asked deletions carry the corrected reason, not the uncommitted-work one.
    const report = evaluate(files.at(-1), ['--details']);
    // Only deletions that stay reviewed: the exact remote-tracking form asks in
    // Strict through its own rule, not the deletion gate.
    const routine = new Set(report.cases.filter(entry => entry.profile === 'recommended' && entry.expected === 'allow')
      .map(entry => entry.name.replace(/-recommended$/, '')));
    for (const row of report.cases.filter(entry => entry.name.startsWith('remote-ref-deletion-') && entry.expected === 'ask'
      && !routine.has(entry.name.replace(/-(loose|recommended|strict)$/, '')))) {
      const explanation = row.evaluation.explanation ?? row.evaluation;
      if (!/-(reflog-expire|replace-delete)-/.test(row.name)) {
        const guidance = (explanation.guidance ?? []).filter(item => item.rule_ref?.rule_id?.startsWith('ref-deletion-'));
        assert.ok(guidance.some(item => item.message === refHistoryReasons['delete-ref']),
          `${row.name}: ${JSON.stringify(explanation.guidance)}`);
      } else {
        // Rules routed through the shared `git` invocation report a `w<N>-` form prefix.
        const applied = explanation.matches.filter(match => match.applied).map(match => match.rule_id.replace(/^w[0-9]+-/, ''));
        assert.ok(applied.some(id => id in refHistoryReasons), `${row.name}: ${JSON.stringify(applied)}`);
      }
    }
  });
