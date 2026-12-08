import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, sep} from 'node:path';
import test, {after, before} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {buildHubCommandPrefixes, previous} from '../../../src/packs/hub/build-command-prefixes.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {compatibleCommands, groupHelpCommands, namedCommands, privateCommands} from '../../../src/packs/hub/command-inventory.mjs';
import {prefixCases, prefixSettings, setting} from '../../../src/packs/hub/command-prefix-cases.mjs';

const temporary = mkdtempSync(join(tmpdir(), 'hub-command-prefixes-'));
const generated = pathToFileURL(temporary + sep);
after(() => rmSync(temporary, {recursive: true, force: true}));
before(() => buildHubCommandPrefixes(generated));

const read = (name, root = generated) => readFileSync(new URL(name, root));
const json = (name, root = generated) => JSON.parse(read(name, root));
const path = name => fileURLToPath(new URL(name, generated));

function cli(executable, args) {
  const result = invoke(executable, args);
  assert.equal(result.status, 0, `${args.join(' ')}\n${result.stderr}${result.stdout?.slice(-4000) ?? ''}`);
  return result.stdout;
}

function invoke(executable, args) {
  const result = spawnSync(executable, args, {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return result;
}

function inventory(words = []) {
  const help = cli(process.env.HUB_BINARY || 'hub', [...words, '--help']);
  const section = help.match(/^Commands:\s*\n((?:  .+\n)+)/m)?.[1];
  if (!section) return [words.join(' ')];
  return section.trim().split('\n').map(line => line.trim().split(/\s+/)[0])
    .flatMap(name => name === 'help' ? [[...words, name].join(' ')] : inventory([...words, name]));
}

test('inventory agrees with the current Hub CLI help', {skip: !process.env.HUB_BINARY}, () => {
  const expected = [...namedCommands, ...groupHelpCommands, ['help']].map(words => words.join(' '));
  assert.deepEqual(inventory().sort(), expected.sort());
});

test('Hub exports only inventoried CLI prefixes, behind an unset-by-default setting', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  const {[setting]: variable, ...variables} = pack.variables;
  assert.deepEqual(variable.values, ['enabled']);
  assert.equal(variable.default, undefined);
  assert.equal(pack.version, '0.1.26');
  assert.deepEqual({...pack, version: old.version, variables, rules: pack.rules.slice(0, old.rules.length)}, old);

  const additions = pack.rules.slice(old.rules.length);
  assert.deepEqual(additions.filter(rule => !rule.agents).map(rule => rule.id),
    ['process-exec-all-workspaces-preview', 'process-exec-all-workspaces']);
  const expected = [...namedCommands, ...compatibleCommands, ...groupHelpCommands,
    ['help'], ['--help'], ['-h'], ['--version'], ['-V']].map(words => words.join(' '));
  const help = old.rules.find(rule => rule.id === 'help-path');
  const prefixes = additions.filter(rule => rule.agents).map(rule => {
    assert.deepEqual(rule.when, [{var: setting, equals: 'enabled'}]);
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'allow'});
    const [[executables, ...words]] = rule.agents.codex.prefixes;
    assert.deepEqual(executables, ['hub', '/usr/bin/hub', '/usr/local/bin/hub', '/opt/homebrew/bin/hub',
      '~/.local/bin/hub', 'hub.exe']);
    if (rule.id.startsWith('codex-host-standalone-')) {
      const original = old.rules.find(entry => entry.id === rule.id.replace('codex-host-standalone-', ''));
      assert.deepEqual(rule.conditions, original.conditions);
    } else {
      assert.deepEqual(rule.conditions, {...help.conditions, arguments: {...help.conditions.arguments, prefix: words}});
    }
    return words.join(' ');
  });
  assert.deepEqual(prefixes.sort(), expected.sort());
  for (const command of privateCommands) {
    assert.ok(!prefixes.some(prefix => command === prefix || command.startsWith(`${prefix} `)), command);
  }

  const inventory = json('commands.json', previous);
  for (const command of inventory.commands) command.rule_ids.push(...additions.map(rule => rule.id));
  assert.deepEqual(json('commands.json'), inventory);
  const retained = await caseFileNames(previous);
  const added = `cases-${retained.length + 1}.json`;
  assert.deepEqual(await caseFileNames(generated), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), prefixCases);
});

test('Shield admits the pack and preserves existing decisions with the prefixes enabled', {skip: !process.env.SHIELD_BINARY}, async () => {
  const pack = path('pack.yml');
  const shield = args => cli(process.env.SHIELD_BINARY, ['__internal', ...args]);
  shield(['validate', '--pack', pack]);
  for (const name of (await caseFileNames(generated)).reverse()) {
    const cases = json(name);
    cases.cases = cases.cases.map(row => ({...row, variables: {...row.variables, ...prefixSettings.variables}}));
    const enabled = path(`enabled-${name}`);
    writeFileSync(enabled, JSON.stringify(cases));
    const result = invoke(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', enabled]);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, cases.cases.length, name);
  }
});
