// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, destination, excluded, githubCodexPrefixesInventory, githubCodexPrefixesPack, guide, prefixes, previous,
  scopedCopies, scopedWhen, version } from '../../../src/packs/github/build-codex-prefixes.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubCodexPrefixCases, prefixCase, prefixRows } from '../../../src/packs/github/codex-prefix-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const profiles = ['loose', 'recommended', 'strict'];
const copyIds = scopedCopies.map(([, id]) => id);
const allowsIn = (rule, profile) => typeof rule.decision === 'string' ? rule.decision === 'allow' : rule.decision[profile] === 'allow';

// Shield's rule: a prefix starts with the rule's literal executable and argument
// prefix, and may only add or narrow positions after it.
function startsWithRule(rule, prefix) {
  const {executable, arguments: grammar} = rule.conditions;
  const executables = typeof executable === 'string' ? [executable] : executable.one_of;
  if (!executables.includes(prefix[0])) return false;
  const positions = grammar.kind === 'prefix' ? grammar.values : grammar.prefix;
  if (!positions?.length || positions.length > prefix.length - 1) return false;
  return positions.every((position, index) => {
    const allowed = typeof position === 'string' ? [position] : position.one_of;
    const given = prefix[index + 1];
    return (Array.isArray(given) ? given : [given]).every(token => allowed.includes(token));
  });
}

test('GitHub 0.11.23 adds only Codex prefixes and scoped copies, and covers every allowed network command', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubCodexPrefixesPack());
  const old = json('pack.yml', previous);
  const withoutAgents = rule => Object.fromEntries(Object.entries(rule).filter(([key]) => key !== 'agents'));
  // Existing rules change only in the prefixes they export; the copies follow them.
  const kept = pack.rules.slice(0, old.rules.length);
  assert.deepEqual(kept.map(rule => rule.id in prefixes ? withoutAgents(rule) : rule), old.rules.map(rule => rule.id in prefixes ? withoutAgents(rule) : rule));
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, {...old});
  const copies = pack.rules.slice(old.rules.length);
  assert.deepEqual(copies.map(rule => rule.id), copyIds);
  for (const [source, id, list] of scopedCopies) {
    const rule = copies.find(entry => entry.id === id);
    assert.deepEqual(rule, {...old.rules.find(entry => entry.id === source), id, when: scopedWhen, agents: {codex: {prefixes: list}}}, id);
  }

  // Each exported prefix is valid for its rule, and only allowing rules export.
  const exported = Object.fromEntries(pack.rules.filter(rule => rule.agents).map(rule => [rule.id, rule.agents.codex.prefixes]));
  assert.deepEqual(exported, {...prefixes, ...Object.fromEntries(scopedCopies.map(([, id, list]) => [id, list]))});
  for (const rule of pack.rules.filter(entry => entry.agents)) {
    assert.ok(allowsIn(rule, 'recommended'), rule.id);
    for (const prefix of rule.agents.codex.prefixes) assert.ok(startsWithRule(rule, prefix), `${rule.id}: ${JSON.stringify(prefix)}`);
  }
  // Every argv rule that allows in Recommended exports a prefix or is excluded with a reason.
  const allowing = pack.rules.filter(rule => rule.conditions.domain === 'argv' && allowsIn(rule, 'recommended'));
  const missing = allowing.filter(rule => !rule.agents && !(rule.id in excluded)).map(rule => rule.id);
  assert.deepEqual(missing, [], 'allowing rules without a prefix or an exclusion reason');
  for (const id of Object.keys(excluded)) {
    const rule = pack.rules.find(entry => entry.id === id);
    assert.ok(rule && allowsIn(rule, 'recommended') && !rule.agents, id);
  }

  const inventory = json('commands.json');
  assert.deepEqual(inventory, await githubCodexPrefixesInventory());
  // The copies join the gh inventory; nothing else changes.
  const before = json('commands.json', previous);
  assert.deepEqual(inventory, {...before, commands: before.commands.map(command =>
    command.name === 'gh' ? {...command, rule_ids: [...command.rule_ids, ...copyIds]} : command)});

  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), githubCodexPrefixCases);
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubCodexPrefixCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function run(pack, cases, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases, ...extra],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {result, report: JSON.parse(result.stdout || '{}')};
}

test('Shield verifies GitHub decisions with the Codex prefixes', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(destination)) {
    const {result, report} = run(path('pack.yml'), path(name));
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
    assert.equal(report.cases.length, json(name).cases.length, name);
  }
});

test('Shield changes no decision from 0.11.22, and scoped copies apply only with the repository setting',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const temporary = mkdtempSync(join(tmpdir(), 'github-codex-prefixes-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    const source = join(temporary, 'cases.json');
    // The expectation is a placeholder: this test compares the two releases' decisions.
    writeFileSync(source, JSON.stringify({schema_version: 1,
      cases: profiles.flatMap(profile => prefixRows.map(row => prefixCase(row, profile, 'allow')))}));
    const decide = pack => {
      const {report} = run(pack, source, ['--details']);
      assert.ok(Array.isArray(report.cases), JSON.stringify(report));
      return new Map(report.cases.map(row => [row.name, row.evaluation]));
    };
    const [now, before] = [decide(path('pack.yml')), decide(path('pack.yml', previous))];
    assert.equal(now.size, prefixRows.length * profiles.length);
    assert.equal(before.size, now.size);
    const rows = new Map(prefixRows.map(row => [row[0], row]));
    for (const [name, evaluation] of now) {
      const [, base, profile] = name.match(/^(.*)-(loose|recommended|strict)$/);
      const [, , decisions, rule, repository] = rows.get(base);
      assert.ok(['allow', 'ask', 'deny'].includes(evaluation.decision), `${name}: ${JSON.stringify(evaluation).slice(0, 300)}`);
      assert.equal(evaluation.decision, before.get(name).decision, name);
      if (decisions) assert.equal(evaluation.decision, decisions[profiles.indexOf(profile)], name);
      const applied = (evaluation.explanation ?? evaluation).matches.filter(match => match.applied).map(match => match.rule_id);
      if (rule) assert.ok(applied.includes(rule), `${name}: ${rule} not in ${applied}`);
      if (!repository) assert.deepEqual(applied.filter(id => copyIds.includes(id)), [], name);
    }
  });
