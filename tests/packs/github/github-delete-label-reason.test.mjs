// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, commentRule, destination, githubDeleteLabelReasonInventory, githubDeleteLabelReasonPack, labelReason,
  labelRule, previous, version } from '../../../src/packs/github/build-delete-label-reason.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubDeleteLabelReasonCases } from '../../../src/packs/github/delete-label-reason-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub delete label reason splits only the label deletion into its own rule', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubDeleteLabelReasonPack());
  const old = json('pack.yml', previous);
  const label = pack.rules.find(rule => rule.id === labelRule);
  const comments = pack.rules.find(rule => rule.id === commentRule);
  assert.deepEqual(label.conditions.graphql.root_fields, ['deleteLabel']);
  assert.equal(label.reason, labelReason);
  assert.match(comments.reason, /^Delete a comment/);
  assert.deepEqual(comments.conditions.graphql.root_fields, ['deleteIssueComment', 'deletePullRequestReviewComment']);
  // Same grammar and decisions; restoring the label field gives the old pack.
  assert.deepEqual(label.conditions.graphql.selection, comments.conditions.graphql.selection);
  assert.deepEqual(label.decision, comments.decision);
  const restored = structuredClone(pack);
  restored.version = old.version;
  restored.rules = restored.rules.filter(rule => rule.id !== labelRule);
  restored.rules.find(rule => rule.id === commentRule).conditions.graphql.root_fields.push('deleteLabel');
  assert.deepEqual(restored, old);
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await githubDeleteLabelReasonInventory());
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), githubDeleteLabelReasonCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubDeleteLabelReasonCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function run(pack, cases, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases,
    ...details], {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  return report;
}
const applied = row => (row.evaluation.explanation ?? row.evaluation).matches.filter(match => match.applied);

test('Shield decides deletions with their own reasons and retains earlier GitHub decisions',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    for (const name of await caseFileNames(previous)) run(path('pack.yml'), path(name));
    const report = run(path('pack.yml'), path(await casesFile()), ['--details']);
    assert.equal(report.cases.length, githubDeleteLabelReasonCases.cases.length);
    for (const row of report.cases) {
      const matches = applied(row);
      const ids = matches.map(match => match.rule_id);
      if (row.name.match(/-label(-typename)?-(loose|recommended|strict)$/)) {
        assert.ok(ids.includes(labelRule), row.name);
        assert.ok(!ids.includes(commentRule), row.name);
        assert.ok(!matches.some(match => /comment/i.test(match.reason)), row.name);
      } else if (row.name.match(/-(issue|review)-comment-/)) {
        assert.ok(ids.includes(commentRule) && !ids.includes(labelRule), row.name);
      } else {
        assert.ok(ids.includes(commentRule) && ids.includes(labelRule), row.name);
      }
    }
  });

test('The previous release described the reported label deletion as a comment deletion',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-github-delete-label-'));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    const file = join(project, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases: [{name: 'reported', profile: 'recommended',
      argv: ['gh', 'api', 'graphql', '-f', 'query=mutation { deleteLabel(input: {id: "LA_kwDOAbCdEf8AAAAB"}) { clientMutationId } }'],
      expected: 'ask'}]}));
    const [row] = run(path('pack.yml', previous), file, ['--details']).cases;
    assert.ok(applied(row).some(match => match.rule_id === commentRule && /^Delete a comment/.test(match.reason)));
  });
