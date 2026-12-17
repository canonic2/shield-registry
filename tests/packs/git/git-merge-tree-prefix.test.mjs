// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {gitMergeTreePrefixFixtureCases, gitMergeTreePrefixPack, mergeTreePrefix, mergeTreePrefixRevision, mergeTreeRule,
  remoteRefDeletionRevision, reviewedMergeTreeRule} from '../../../src/packs/git/build-allow-by-default.mjs';
import {caseFileNames, splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {gitMergeTreePrefixCases} from '../../../src/packs/git/merge-tree-prefix-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const directory = version => new URL(`../../../packs/canonic/git/${version}/`, import.meta.url);
const current = directory(mergeTreePrefixRevision);
const previous = directory(remoteRefDeletionRevision);
const read = (base, name) => JSON.parse(readFileSync(new URL(name, base)));

test('Git merge-tree exports one Codex prefix and keeps the prior policy', async () => {
  const pack = read(current, 'pack.yml');
  assert.deepEqual(pack, await gitMergeTreePrefixPack());
  const old = read(previous, 'pack.yml');
  // Only one rule is added, after the others.
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -1)}, old);
  const rule = pack.rules.at(-1);
  const reviewed = old.rules.find(entry => entry.id === reviewedMergeTreeRule);
  assert.equal(rule.id, mergeTreeRule);
  // The reviewed grammar and decision, without the invocation group, which a
  // Codex prefix can't follow.
  assert.deepEqual(rule.conditions, reviewed.conditions);
  assert.deepEqual(rule.decision, reviewed.decision);
  assert.equal(reviewed.invocation, 'git');
  assert.equal(rule.invocation, undefined);
  assert.deepEqual(rule.agents, {codex: {prefixes: [mergeTreePrefix]}});
  // Shield writes the prefix only where the rule allows: Loose and Recommended.
  assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
  assert.deepEqual(mergeTreePrefix, [rule.conditions.executable, ...rule.conditions.arguments.prefix]);
  assert.deepEqual(Object.fromEntries(pack.rules.filter(entry => entry.agents).map(entry => [entry.id, entry.agents.codex.prefixes])), {
    'gate-public-rebase-onto': [['git', '-C', '.gate/repos/public', 'rebase', '--onto']],
    'gate-public-stash-apply': [['git', '--git-dir=.gate/repos/public/.git', '--work-tree=.', 'stash', 'apply']],
    [mergeTreeRule]: [mergeTreePrefix],
  });
  const all = gitMergeTreePrefixFixtureCases();
  const fixtures = splitCaseFiles({schema_version: 1, cases: all});
  assert.deepEqual(await caseFileNames(current), fixtures.map(([file]) => file));
  for (const [file, document] of fixtures)
    assert.equal(readFileSync(new URL(file, current), 'utf8'), JSON.stringify(document, null, 2) + '\n', file);
  const previousCases = (await caseFileNames(previous)).flatMap(file => read(previous, file).cases);
  assert.deepEqual(all.slice(0, previousCases.length), previousCases);
  assert.deepEqual(all.slice(previousCases.length), gitMergeTreePrefixCases());
  assert.deepEqual(read(current, 'commands.json'), read(previous, 'commands.json'));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...fixtures.map(([, document]) => document)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = read(import.meta.url, '../../../release.json');
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/git/${mergeTreePrefixRevision}/pack.yml`).length, 1);
});

function evaluate(cases, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', new URL('pack.yml', current).pathname, '--cases', cases, ...details],
  {cwd: new URL('../../..', import.meta.url).pathname, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  return report;
}

test('Production Shield decides merge-tree and the retained cases across profiles',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    for (const file of await caseFileNames(current)) evaluate(new URL(file, current).pathname, ['--details']);
  });

// The prefix rule decides the reviewed forms it covers.
test('The prefix rule decides reviewed merge-tree forms', {skip: !process.env.SHIELD_BINARY}, async () => {
  const [last] = (await caseFileNames(current)).slice(-1);
  const report = evaluate(new URL(last, current).pathname, ['--details']);
  const reviewed = ['write-tree', 'name-only', 'merge-base', 'strategy-option', 'plain', 'trivial-merge'];
  for (const name of reviewed) for (const profile of ['loose', 'recommended', 'strict']) {
    const row = report.cases.find(entry => entry.name === `merge-tree-${name}-${profile}`);
    assert.ok(row, `${name}-${profile}`);
    const matches = (row.evaluation.explanation ?? row.evaluation).matches;
    assert.ok(matches.some(match => match.applied && match.rule_id === mergeTreeRule),
      `${row.name}: ${JSON.stringify(matches.filter(match => match.applied).map(match => match.rule_id))}`);
  }
});
