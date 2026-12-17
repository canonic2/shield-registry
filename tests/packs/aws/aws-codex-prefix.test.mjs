// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { serviceModels, services } from '../../../src/packs/aws/cli-services.mjs';
import { awsCase, awsCodexPrefixCases, profiles, rows } from '../../../src/packs/aws/codex-prefix-cases.mjs';
import { awsCodexPrefixInventory, awsCodexPrefixPack, casesFile, copyIds, destination, guide, previous, sourceId,
  version } from '../../../src/packs/aws/build-codex-prefix.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const executables = ['aws', '/bin/aws', '/usr/bin/aws', '/usr/local/bin/aws', '/opt/homebrew/bin/aws'];

test('AWS 0.2.2 adds only the opt-out setting and the copy exporting the aws SERVICE prefixes', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await awsCodexPrefixPack());
  const old = json('pack.yml', previous);
  const changed = ['version', 'capabilities', 'variables', 'rules'];
  const rest = document => Object.fromEntries(Object.entries(document).filter(([key]) => !changed.includes(key)));
  assert.deepEqual(rest(pack), rest(old));
  assert.deepEqual(Object.keys(pack), Object.keys(old));
  assert.equal(pack.version, version);
  assert.deepEqual(pack.capabilities, [...old.capabilities, 'agent-outputs-v1']);
  assert.deepEqual(pack.variables, {...old.variables, codex_host_aws_cli: pack.variables.codex_host_aws_cli});
  // An opt-out: one choice, no default, so the prefix is published while it is unset.
  assert.deepEqual(pack.variables.codex_host_aws_cli.type, 'choice');
  assert.deepEqual(pack.variables.codex_host_aws_cli.values, ['disabled']);
  assert.equal(pack.variables.codex_host_aws_cli.default, undefined);

  // Existing rules are unchanged; the copies follow them.
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.equal(old.rules.some(rule => rule.agents), false);
  const copies = pack.rules.slice(old.rules.length);
  assert.deepEqual(copies.map(rule => rule.id), Array.from({length: 15}, (_, index) => `service-help-codex-host-${index + 1}`));
  assert.deepEqual(copyIds, copies.map(rule => rule.id));
  const source = old.rules.find(rule => rule.id === sourceId);
  assert.deepEqual(source.conditions.arguments,
    {kind: 'sequence', prefix: [{regex: '[a-z0-9][a-z0-9-]*'}, 'help'], rest: {kind: 'none'}});
  // Together the copies list every service once, each copy at most 32.
  const groups = copies.map(copy => copy.conditions.arguments.prefix[0].one_of);
  assert.deepEqual(groups.flat(), services);
  assert.ok(groups.every(group => group.length <= 32));
  for (const [index, copy] of copies.entries()) {
    assert.deepEqual(copy.when, [{var: 'codex_host_aws_cli', set: false}]);
    assert.deepEqual(copy.agents, {codex: {prefixes: [[executables, groups[index]]]}});
    assert.deepEqual(copy.conditions.executable, {one_of: executables});
    // Each copy keeps its source's decision and reason, and narrows `SERVICE help`
    // to its services, which become its literal argument prefix.
    assert.deepEqual({...copy, id: source.id, when: undefined, agents: undefined, conditions: undefined},
      {...source, when: undefined, agents: undefined, conditions: undefined});
    assert.deepEqual({...copy.conditions, arguments: undefined}, {...source.conditions, arguments: undefined});
    assert.deepEqual(copy.conditions.arguments,
      {kind: 'sequence', prefix: [{one_of: groups[index]}], rest: {kind: 'each', match: 'help', min: 1, max: 1}});
    assert.deepEqual(copy.decision, {loose: 'allow', recommended: 'allow', strict: 'allow'});
  }
  // Every service also matches the source's service pattern, so the copy allows
  // nothing the source doesn't.
  assert.ok(services.every(name => /^[a-z0-9][a-z0-9-]*$/.test(name)));
  assert.equal(serviceModels.length, 457);
  assert.deepEqual(services, [...new Set(services)].sort());
  for (const name of ['sts', 'ecs', 'elbv2', 's3', 's3api', 'logs', 'deploy', 'configservice', 'ddb'])
    assert.ok(services.includes(name), name);

  const inventory = json('commands.json');
  assert.deepEqual(inventory, await awsCodexPrefixInventory());
  const before = json('commands.json', previous);
  assert.deepEqual(inventory.commands.map(command => command.rule_ids),
    before.commands.map(command => command.rule_ids.includes(sourceId) ? [...command.rule_ids, ...copyIds] : command.rule_ids));

  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), awsCodexPrefixCases);
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const document of [pack, awsCodexPrefixCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/aws/${version}/pack.yml`).length, 1);
});

function shield(args) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {result, report: JSON.parse(result.stdout || '{}')};
}

test('Shield validates AWS 0.2.2 and verifies every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const validated = shield(['validate', '--pack', path('pack.yml')]);
  assert.equal(validated.result.status, 0, `${validated.result.stdout}${validated.result.stderr}`);
  for (const name of await caseFileNames(destination)) {
    const {result, report} = shield(['test-pack', '--pack', path('pack.yml'), '--cases', path(name)]);
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
    assert.equal(report.cases.length, json(name).cases.length, name);
  }
});

test('Shield changes no AWS decision from 0.2.1, and the copy applies only to aws SERVICE help without the opt-out',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const temporary = mkdtempSync(join(tmpdir(), 'aws-codex-prefix-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    // Expectations are placeholders: this test compares the two releases.
    const cases = profiles.flatMap(profile => rows.map(row => awsCase(row, profile, 'allow')));
    // 0.2.1 declares no such setting; it decides without one.
    const unbound = cases.map(({variables, ...rest}) => {
      const {codex_host_aws_cli: _, ...kept} = variables ?? {};
      return Object.keys(kept).length ? {...rest, variables: kept} : rest;
    });
    const decide = (pack, list, label) => {
      const source = join(temporary, `${label}.json`);
      writeFileSync(source, JSON.stringify({schema_version: 1, cases: list}));
      const {report} = shield(['test-pack', '--pack', pack, '--cases', source, '--details']);
      assert.ok(Array.isArray(report.cases), JSON.stringify(report).slice(0, 2000));
      return new Map(report.cases.map(row => [row.name, row.evaluation]));
    };
    const now = decide(path('pack.yml'), cases, 'now');
    const before = decide(path('pack.yml', previous), unbound, 'before');
    assert.equal(now.size, rows.length * profiles.length);
    assert.equal(before.size, now.size);
    const byName = new Map(rows.map(row => [row[0], row]));
    for (const [name, evaluation] of now) {
      const [, base, profile] = name.match(/^(.*)-(loose|recommended|strict)$/);
      const [, , decisions, rule] = byName.get(base);
      assert.ok(['allow', 'ask', 'deny'].includes(evaluation.decision), `${name}: ${JSON.stringify(evaluation).slice(0, 300)}`);
      assert.equal(evaluation.decision, before.get(name).decision, name);
      if (decisions) assert.equal(evaluation.decision, decisions[profiles.indexOf(profile)], name);
      const applied = (evaluation.explanation ?? evaluation).matches.filter(match => match.applied).map(match => match.rule_id);
      if (rule) assert.ok(applied.includes(rule), `${name}: ${rule} not in ${applied}`);
      for (const id of copyIds) if (rule !== id) assert.equal(applied.includes(id), false, `${name}: ${id} applied`);
    }
  });
