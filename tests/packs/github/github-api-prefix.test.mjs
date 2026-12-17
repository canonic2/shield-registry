// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, destination, githubApiPrefixPack, guide, prefix, previous, ruleId, version } from '../../../src/packs/github/build-api-prefix.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { apiCase, apiRows, githubApiPrefixCases } from '../../../src/packs/github/api-prefix-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const profiles = ['loose', 'recommended', 'strict'];

test('GitHub 0.11.24 only adds the gh api Codex prefix to repository-rest-read-0', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubApiPrefixPack());
  const old = json('pack.yml', previous);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  assert.equal(pack.rules.length, old.rules.length);
  pack.rules.forEach((rule, index) => assert.deepEqual(rule,
    rule.id === ruleId ? {...old.rules[index], agents: {codex: {prefixes: [prefix]}}} : old.rules[index], rule.id));
  const rule = pack.rules.find(entry => entry.id === ruleId);
  // The prefix is the rule's literal executable and argument prefix, and the rule
  // allows in every profile with the repository setting.
  assert.deepEqual(rule.conditions.arguments.prefix, ['api']);
  assert.ok(rule.conditions.executable.one_of.includes('gh'));
  assert.deepEqual(prefix, ['gh', ...rule.conditions.arguments.prefix]);
  assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'allow'});
  assert.deepEqual(rule.when, [{var: 'repository', set: true}]);

  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), githubApiPrefixCases);
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubApiPrefixCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function run(pack, cases, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases, ...extra],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {result, report: JSON.parse(result.stdout || '{}')};
}

test('Shield verifies GitHub decisions with the gh api prefix', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(destination)) {
    const {result, report} = run(path('pack.yml'), path(name));
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
    assert.equal(report.cases.length, json(name).cases.length, name);
  }
});

test('Shield changes no gh api decision from 0.11.23', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = mkdtempSync(join(tmpdir(), 'github-api-prefix-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const source = join(temporary, 'cases.json');
  // The expectation is a placeholder: this test compares the two releases' decisions.
  writeFileSync(source, JSON.stringify({schema_version: 1,
    cases: profiles.flatMap(profile => apiRows.map(row => apiCase(row, profile, 'allow')))}));
  const decide = pack => {
    const {report} = run(pack, source, ['--details']);
    assert.ok(Array.isArray(report.cases), JSON.stringify(report));
    return new Map(report.cases.map(row => [row.name, row.evaluation]));
  };
  const [now, before] = [decide(path('pack.yml')), decide(path('pack.yml', previous))];
  assert.equal(now.size, apiRows.length * profiles.length);
  assert.equal(before.size, now.size);
  const rows = new Map(apiRows.map(row => [row[0], row]));
  for (const [name, evaluation] of now) {
    const [, base, profile] = name.match(/^(.*)-(loose|recommended|strict)$/);
    const [, , decisions, rule] = rows.get(base);
    assert.ok(['allow', 'ask', 'deny'].includes(evaluation.decision), `${name}: ${JSON.stringify(evaluation).slice(0, 300)}`);
    assert.equal(evaluation.decision, before.get(name).decision, name);
    if (decisions) assert.equal(evaluation.decision, decisions[profiles.indexOf(profile)], name);
    const applied = (evaluation.explanation ?? evaluation).matches.filter(match => match.applied).map(match => match.rule_id);
    if (rule) assert.ok(applied.includes(rule), `${name}: ${rule} not in ${applied}`);
  }
});
