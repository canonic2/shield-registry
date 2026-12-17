// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, codexHostInventory, codexHostPack, copyIds, destinationOf, engine, guide, packs, previousOf, variableOf,
  whenOf } from '../../../src/packs/shared/build-codex-host-access.mjs';
import { codexHostCases, hostCase, profiles, rows, variables } from '../../../src/packs/shared/codex-host-access-cases.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const names = Object.keys(packs);
const read = (name, root) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root) => fileURLToPath(new URL(name, root));
const decisionIn = (rule, profile) => typeof rule.decision === 'string' ? rule.decision : rule.decision[profile];

// Shield's rule: a prefix starts with the rule's literal executable and argument
// prefix, and may only add or narrow positions after it.
function startsWithRule(rule, prefix) {
  const {executable, arguments: grammar} = rule.conditions;
  const executables = typeof executable === 'string' ? [executable] : executable.one_of;
  if (!executables || !(Array.isArray(prefix[0]) ? prefix[0] : [prefix[0]]).every(token => executables.includes(token))) return false;
  const positions = grammar.kind === 'prefix' ? grammar.values : grammar.prefix;
  if (!positions?.length || positions.length > prefix.length - 1) return false;
  return positions.every((position, index) => {
    const allowed = typeof position === 'string' ? [position] : position.one_of;
    const given = prefix[index + 1];
    return (Array.isArray(given) ? given : [given]).every(token => allowed.includes(token));
  });
}

// The exported prefixes, written out independently of the builder.
const expectedPrefixes = {
  workbench: {
    'cli-workbench-codex-host-page': [['page', ['screenshot', 'sheet', 'snapshot', 'console', 'check', 'inspect', 'compare']]],
    'cli-workbench-codex-host-image-list': [['image', 'list']],
  },
  testrun: {
    'cli-testrun-codex-host-browser': [['browser', ['connect', 'disconnect', 'cancel', 'status', 'list', 'doctor']]],
    'cli-testrun-codex-host-observe': [['observe']],
  },
  hub: {
    'workspace-list-codex-host': [['workspace', 'list']],
    'workspace-show-codex-host': [[['workspace', 'task'], 'show']],
    'task-history-codex-host': [['task', 'history']],
    'task-step-list-codex-host': [['task', 'step', ['list', 'next']]],
  },
  gate: {'status-codex-host': [['status']], 'diff-codex-host': [['diff']]},
};
const expectedExecutables = {
  workbench: ['workbench', 'workbench.cmd', 'workbench.exe', '/usr/bin/workbench', '/usr/local/bin/workbench', '/opt/homebrew/bin/workbench', '~/.local/bin/workbench'],
  testrun: ['testrun', 'testrun.exe', '/usr/bin/testrun', '/usr/local/bin/testrun', '/opt/homebrew/bin/testrun', '~/.local/bin/testrun'],
  hub: ['hub', '/usr/bin/hub', '/usr/local/bin/hub', '/opt/homebrew/bin/hub', '~/.local/bin/hub', 'hub.exe'],
  gate: ['gate', '/usr/bin/gate', '/usr/local/bin/gate', '/opt/homebrew/bin/gate', '~/.local/bin/gate'],
};

for (const name of names) {
  const {version, variable} = packs[name];
  const destination = destinationOf(name);
  const previous = previousOf(name);

  test(`${name} ${version} adds only an opt-in setting and Codex host-access copies`, async () => {
    const pack = json('pack.yml', destination);
    assert.deepEqual(pack, await codexHostPack(name));
    const old = json('pack.yml', previous);
    assert.equal(variable, variables[name]);
    assert.deepEqual(pack.variables, {...old.variables, [variable]: variableOf(name)});
    assert.equal(pack.variables[variable].default, undefined);
    assert.deepEqual(pack.engines, {shield: engine});
    assert.deepEqual(pack.capabilities.filter(capability => !old.capabilities.includes(capability)),
      ['agent-outputs-v1', 'variables-v1'].filter(capability => !old.capabilities.includes(capability)));
    const changed = ['version', 'engines', 'capabilities', 'variables', 'rules'];
    const rest = document => Object.fromEntries(Object.entries(document).filter(([key]) => !changed.includes(key)));
    assert.deepEqual(rest(pack), rest(old));
    assert.deepEqual(Object.keys(pack).filter(key => key !== 'variables'), Object.keys(old).filter(key => key !== 'variables'));
    // Existing rules are unchanged; the copies follow them.
    assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
    assert.equal(old.rules.some(rule => rule.agents), false);
    const copies = pack.rules.slice(old.rules.length);
    assert.deepEqual(copies.map(rule => rule.id), copyIds(name));
    assert.deepEqual(Object.fromEntries(copies.map(rule => [rule.id, rule.agents.codex.prefixes.map(([, ...words]) => words)])), expectedPrefixes[name]);
    for (const [source, id] of packs[name].copies) {
      const rule = copies.find(entry => entry.id === id);
      const origin = old.rules.find(entry => entry.id === source);
      assert.deepEqual(rule.when, whenOf(name));
      assert.deepEqual(rule.when, [{var: variables[name], equals: 'enabled'}]);
      // A copy keeps its source's decision, reason and everything but its command words.
      assert.deepEqual({...rule, id: source, when: undefined, agents: undefined, conditions: undefined},
        {...origin, when: undefined, agents: undefined, conditions: undefined}, id);
      assert.deepEqual({...rule.conditions, executable: undefined, arguments: undefined},
        {...origin.conditions, executable: undefined, arguments: undefined}, id);
      for (const profile of profiles) assert.equal(decisionIn(rule, profile), 'allow', `${id} ${profile}`);
      assert.deepEqual(rule.conditions.executable, {one_of: expectedExecutables[name]}, id);
      for (const prefix of rule.agents.codex.prefixes) {
        assert.deepEqual(prefix[0], expectedExecutables[name], id);
        assert.ok(startsWithRule(rule, prefix), `${id}: ${JSON.stringify(prefix)}`);
      }
    }

    const inventory = json('commands.json', destination);
    assert.deepEqual(inventory, await codexHostInventory(name));
    const before = json('commands.json', previous);
    assert.deepEqual(inventory.commands.map(command => command.name), before.commands.map(command => command.name));
    for (const [index, command] of inventory.commands.entries()) {
      const kept = before.commands[index].rule_ids;
      assert.deepEqual(command.rule_ids.slice(0, kept.length), kept);
      assert.ok(command.rule_ids.slice(kept.length).every(id => copyIds(name).includes(id)), command.name);
    }
    assert.ok(copyIds(name).every(id => inventory.commands.some(command => command.rule_ids.includes(id))));

    const added = await casesFile(name);
    const retained = await caseFileNames(previous);
    assert.deepEqual(await caseFileNames(destination), [...retained, added]);
    for (const file of ['LICENSE', ...retained]) assert.deepEqual(read(file, destination), read(file, previous), file);
    assert.deepEqual(json(added, destination), codexHostCases(name));
    assert.equal(read('README.md', destination).toString(), guide(name));
    const validate = schemaValidator(schema);
    for (const document of [pack, codexHostCases(name)]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
    const manifest = json('../../../release.json', import.meta.url);
    assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/${name}/${version}/pack.yml`).length, 1);
  });
}

function shield(args) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {result, report: JSON.parse(result.stdout || '{}')};
}

test('Shield validates each pack and verifies every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of names) {
    const destination = destinationOf(name);
    const validated = shield(['validate', '--pack', path('pack.yml', destination)]);
    assert.equal(validated.result.status, 0, `${name}: ${validated.result.stdout}${validated.result.stderr}`);
    for (const file of await caseFileNames(destination)) {
      const {result, report} = shield(['test-pack', '--pack', path('pack.yml', destination), '--cases', path(file, destination)]);
      assert.equal(result.status, 0, `${name} ${file}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
      assert.equal(report.cases.length, json(file, destination).cases.length, `${name} ${file}`);
    }
  }
});

// Decisions and applied rules for cases, keyed by case name.
function decide(pack, cases, temporary, label) {
  const source = join(temporary, `${label}.json`);
  writeFileSync(source, JSON.stringify({schema_version: 1, cases}));
  const {report} = shield(['test-pack', '--pack', pack, '--cases', source, '--details']);
  assert.ok(Array.isArray(report.cases), JSON.stringify(report).slice(0, 2000));
  return new Map(report.cases.map(row => [row.name, row.evaluation]));
}
const applied = evaluation => (evaluation.explanation ?? evaluation).matches.filter(match => match.applied).map(match => match.rule_id);

for (const name of names) {
  test(`Shield changes no ${name} decision from ${packs[name].previous}, and the copies apply only with the setting`,
    {skip: !process.env.SHIELD_BINARY}, t => {
      const temporary = mkdtempSync(join(tmpdir(), `codex-host-${name}-`));
      t.after(() => rmSync(temporary, {recursive: true, force: true}));
      // Expectations are placeholders: this test compares the two releases.
      const cases = profiles.flatMap(profile => rows[name].map(row => hostCase(name, row, profile, 'allow')));
      // The previous release declares no such setting; it decides without one.
      const unbound = cases.map(({variables: _, ...rest}) => rest);
      const now = decide(path('pack.yml', destinationOf(name)), cases, temporary, 'now');
      const before = decide(path('pack.yml', previousOf(name)), unbound, temporary, 'before');
      assert.equal(now.size, rows[name].length * profiles.length);
      assert.equal(before.size, now.size);
      const byLabel = new Map(rows[name].map(row => [row[0], row]));
      for (const [caseName, evaluation] of now) {
        const [, label, profile] = caseName.match(/^(.*)-(loose|recommended|strict)$/);
        const [, , decisions, rule] = byLabel.get(label);
        assert.ok(['allow', 'ask', 'deny'].includes(evaluation.decision), `${caseName}: ${JSON.stringify(evaluation).slice(0, 300)}`);
        assert.equal(evaluation.decision, before.get(caseName).decision, caseName);
        if (decisions) assert.equal(evaluation.decision, decisions[profiles.indexOf(profile)], caseName);
        const ids = applied(evaluation);
        if (rule) assert.ok(ids.includes(rule), `${caseName}: ${rule} not in ${ids}`);
        else assert.deepEqual(ids.filter(id => copyIds(name).includes(id)), [], caseName);
      }
    });
}

// The per-user install: Shield matches `~/.local/bin/TOOL` against the account's
// absolute path, which published fixtures can't name.
const homeRows = {
  workbench: [['page', 'screenshot', 'pages/jobs.html'], 'cli-workbench-codex-host-page', ['page', 'screenshot', 'pages/jobs.html', '--project', '/outside/site']],
  testrun: [['browser', 'status'], 'cli-testrun-codex-host-browser', ['browser', 'connect', '--engine=chrome', '--microphone-fixture=/outside/acme.wav']],
  hub: [['workspace', 'list'], 'workspace-list-codex-host', ['mcp', 'catalog', 'probe', 'acme', '--agent-config=.git/config.yml']],
  gate: [['diff'], 'diff-codex-host', ['diff', '--project=/outside/repo']],
};

test('the per-user installs get the same decisions, and the copies apply to them', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = mkdtempSync(join(tmpdir(), 'codex-host-home-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  for (const name of names) {
    const installed = join(homedir(), '.local', 'bin', name);
    const [routine, copy, nearby] = homeRows[name];
    const bound = {variables: {[variables[name]]: 'enabled'}};
    const cases = profiles.flatMap(profile => [
      {name: `routine-${profile}`, profile, argv: [installed, ...routine], ...bound, expected: 'allow'},
      {name: `nearby-${profile}`, profile, argv: [installed, ...nearby], ...bound, expected: 'allow'},
    ]);
    const now = decide(path('pack.yml', destinationOf(name)), cases, temporary, `${name}-now`);
    const before = decide(path('pack.yml', previousOf(name)), cases.map(({variables: _, ...rest}) => rest), temporary, `${name}-before`);
    for (const profile of profiles) {
      const routineCase = now.get(`routine-${profile}`);
      assert.equal(routineCase.decision, 'allow', `${name} routine ${profile}`);
      assert.ok(applied(routineCase).includes(copy), `${name} ${profile}: ${copy} not in ${applied(routineCase)}`);
      for (const kind of ['routine', 'nearby'])
        assert.equal(now.get(`${kind}-${profile}`).decision, before.get(`${kind}-${profile}`).decision, `${name} ${kind} ${profile}`);
      assert.notEqual(now.get(`nearby-${profile}`).decision, 'allow', `${name} nearby ${profile}`);
    }
  }
});
