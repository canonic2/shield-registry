// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {authRelayCaseFile, directory, guide, hubAuthRelayPack, previous, relayCommand, relayRuleIds, version}
  from '../../../src/packs/hub/build-auth-relay.mjs';
import {authRelayCases} from '../../../src/packs/hub/auth-relay-cases.mjs';
import {traceCommands} from '../../../src/packs/hub/build-agent-traces.mjs';
import {commands as reportCommands} from '../../../src/packs/hub/build-report-analysis.mjs';
import {groupHelpCommands, laterCommands, namedCommands} from '../../../src/packs/hub/command-inventory.mjs';
import {helpCommands as turnCommands} from '../../../src/packs/hub/build-agent-turns.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Hub auth relay adds its rule and help rules and keeps the rest of 0.1.30', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await hubAuthRelayPack());
  const old = json('pack.yml', previous);
  const added = pack.rules.filter(rule => relayRuleIds.includes(rule.id));
  assert.deepEqual(added.map(rule => [rule.id, rule.conditions.arguments.values, rule.decision]), [
    [relayRuleIds[0], relayCommand, {loose: 'allow', recommended: 'allow', strict: 'ask'}],
    [relayRuleIds[1], [...relayCommand, '--help'], {loose: 'allow', recommended: 'allow', strict: 'allow'}],
    [relayRuleIds[2], [...relayCommand, '-h'], {loose: 'allow', recommended: 'allow', strict: 'allow'}],
  ]);
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.filter(rule => !relayRuleIds.includes(rule.id))}, old);
  assert.equal(read('README.md').toString(), guide);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await authRelayCaseFile()]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await authRelayCaseFile()), authRelayCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, authRelayCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/hub/${version}/pack.yml`).length, 1);
});

function shield(args) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
    {cwd: fileURLToPath(new URL('../../..', import.meta.url)), encoding: 'utf8', timeout: 120_000,
      maxBuffer: 16 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  return {status: result.status, report, details: JSON.stringify(failed ?? report, null, 1) + result.stderr};
}

test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const validated = shield(['validate', '--pack', path('pack.yml')]);
  assert.equal(validated.status, 0, validated.details);
  for (const name of await caseFileNames(directory)) {
    const {status, report, details} = shield(['test-pack', '--pack', path('pack.yml'), '--cases', path(name)]);
    assert.equal(status, 0, `${name}: ${details}`);
    assert.equal(report.cases.length, json(name).cases.length, name);
  }
});

test('0.1.30 asked about the relay forms this version allows', {skip: !process.env.SHIELD_BINARY}, t => {
  const base = mkdtempSync(join(tmpdir(), 'hub-auth-relay-'));
  t.after(() => rmSync(base, {recursive: true, force: true}));
  const cases = join(base, 'cases.json');
  const changed = authRelayCases.cases.filter(row => row.profile === 'recommended' && row.argv?.includes('relay')
    && !row.argv.some(word => word === '-h' || word === '--help'))
    .map(row => ({...row, expected: 'ask'}));
  assert.equal(changed.length, 7);
  writeFileSync(cases, JSON.stringify({schema_version: 1, cases: changed}));
  const {status, details} = shield(['test-pack', '--pack', path('pack.yml', previous), '--cases', cases]);
  assert.equal(status, 0, details);
});

// The CLI leaves Hub's help lists, walked recursively.
function inventory(words = []) {
  const result = spawnSync(process.env.HUB_BINARY || 'hub', [...words, '--help'], {encoding: 'utf8', timeout: 120_000});
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const section = result.stdout.match(/^Commands:\s*\n((?:  .+\n)+)/m)?.[1];
  if (!section) return [words.join(' ')];
  return section.trim().split('\n').map(line => line.trim().split(/\s+/)[0])
    .flatMap(name => name === 'help' ? [[...words, name].join(' ')] : inventory([...words, name]));
}

test('installed Hub CLI agrees with the reviewed command inventory when available', {skip: !process.env.HUB_BINARY}, () => {
  const commands = [...namedCommands, ...groupHelpCommands, ...laterCommands, ['help'], ['lint'], relayCommand,
    ...['list', 'show', 'delete', 'prune', 'help', ...reportCommands].map(leaf => ['report', leaf]),
    ...traceCommands.map(leaf => ['trace', leaf]), ...turnCommands.map(leaf => ['agent', leaf])].map(words => words.join(' '));
  assert.deepEqual(inventory().sort(), commands.sort());
});
