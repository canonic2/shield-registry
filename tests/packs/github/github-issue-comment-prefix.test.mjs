// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, destination, githubIssueCommentPrefixInventory, githubIssueCommentPrefixPack, issueCommentPrefix,
  issueCommentRule, previous, version } from '../../../src/packs/github/build-issue-comment-prefix.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubIssueCommentPrefixCases, issueCommentRows } from '../../../src/packs/github/issue-comment-prefix-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub issue comment adds only the dedicated rule, its prefix and fixtures', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubIssueCommentPrefixPack());
  const old = json('pack.yml', previous);
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -1)}, old);
  const rule = pack.rules.at(-1);
  const change = old.rules.find(entry => entry.id === 'issue-pr-change');
  assert.equal(rule.id, issueCommentRule);
  // Shield writes a Codex prefix only while its rule is active and allows: with
  // the repository setting, in Loose and Recommended, never in Strict.
  assert.deepEqual(rule.agents.codex.prefixes, [issueCommentPrefix]);
  assert.deepEqual(rule.when, [{var: 'repository', set: true}]);
  assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
  assert.deepEqual(rule.decision, change.decision);
  assert.deepEqual(rule.conditions.arguments.prefix, ['issue', 'comment']);
  assert.deepEqual({...rule.conditions.arguments, prefix: change.conditions.arguments.prefix}, change.conditions.arguments);
  assert.ok(rule.conditions.executable.one_of.includes(issueCommentPrefix[0]));
  assert.ok(pack.capabilities.includes('agent-outputs-v1'));
  // Codex prefixes stay limited to tracker reads and this one write.
  assert.deepEqual(Object.fromEntries(pack.rules.filter(entry => entry.agents).map(entry => [entry.id, entry.agents.codex.prefixes])), {
    'issue-pr-list': [['gh', ['issue', 'pr'], 'list']],
    'issue-pr-view': [['gh', ['issue', 'pr'], 'view']],
    'read-options': [['gh', 'label', 'list']],
    [issueCommentRule]: [issueCommentPrefix],
  });
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await githubIssueCommentPrefixInventory());
  assert.equal(inventory.commands.find(command => command.name === 'gh').rule_ids.at(-1), issueCommentRule);
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), githubIssueCommentPrefixCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubIssueCommentPrefixCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function evaluate(name, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
    '--cases', path(name), ...details], {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  assert.equal(report.cases.length, json(name).cases.length);
  return report;
}

test('Shield decides issue comments and retains earlier GitHub decisions', {skip: !process.env.SHIELD_BINARY},
  async () => { for (const name of await caseFileNames(destination)) evaluate(name); });

test('Shield applies the prefix rule only to allowed issue comments in listed repositories', {skip: !process.env.SHIELD_BINARY},
  async () => {
    const applies = new Map(issueCommentRows.map(([name, , , applied]) => [name, applied]));
    const report = evaluate(await casesFile(), ['--details']);
    for (const row of report.cases) {
      const base = row.name.replace(/^issue-comment-/, '').replace(/-(loose|recommended|strict)$/, '');
      const matches = (row.evaluation.explanation ?? row.evaluation).matches;
      const applied = matches.some(match => match.applied && match.rule_id === issueCommentRule);
      assert.equal(applied, applies.get(base) ?? false, `${row.name}: ${JSON.stringify(matches.filter(match => match.applied))}`);
    }
  });
