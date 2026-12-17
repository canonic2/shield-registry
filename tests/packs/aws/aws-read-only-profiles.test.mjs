// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {awsReadOnlyProfilesPack, consuming, directory, previous, variables, version} from '../../../src/packs/aws/build-read-only-profiles.mjs';
import {awsReadOnlyProfileCases} from '../../../src/packs/aws/read-only-profile-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');
const newGates = ['allowed-profiles', 'allowed-profiles-with-emulator', 'mcp-single-allowed-profile', 'mcp-allowed-profiles'];

test('the candidate adds profile lists and read-only rules and retains the published AWS policy and fixtures', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const base = JSON.parse(await read('pack.yml', previous));
  assert.equal(pack.version, version);
  assert.deepEqual(pack, await awsReadOnlyProfilesPack());
  const added = pack.rules.slice(base.rules.length);
  assert.ok(added.length > 0 && added.every(rule => rule.id.startsWith('read-only-')));
  assert.deepEqual(pack.preconditions.slice(base.preconditions.length).map(gate => gate.id), newGates);
  assert.deepEqual({...pack, version: base.version, description: base.description, rules: pack.rules.slice(0, base.rules.length),
    preconditions: pack.preconditions.slice(0, base.preconditions.length), variables: base.variables}, base);
  assert.deepEqual(pack.variables, {...base.variables, ...variables});

  // Each read-only rule mirrors one data or exposure rule, never a stricter class.
  for (const rule of added) {
    const source = base.rules.find(candidate => `read-only-${candidate.id}` === rule.id);
    assert.ok(source, rule.id);
    assert.deepEqual(source.decision, {loose: 'allow', recommended: 'ask', strict: 'ask'}, rule.id);
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'}, rule.id);
    const text = JSON.stringify(rule.conditions.arguments.prefix);
    for (const op of consuming[source.id] ?? []) assert.ok(!text.includes(`"${op}"`), `${rule.id} keeps ${op}`);
  }
  assert.ok(!added.some(rule => rule.id === 'read-only-data-sqs' || rule.id === 'read-only-data-qconnect'));

  const previousCases = await caseFileNames(previous);
  const newCaseFile = `cases-${previousCases.length + 1}.json`;
  assert.deepEqual(await caseFileNames(directory), [...previousCases, newCaseFile]);
  for (const name of ['LICENSE', ...previousCases])
    assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(JSON.parse(await read(newCaseFile)), awsReadOnlyProfileCases);
  const inventory = JSON.parse(await read('commands.json', previous));
  inventory.commands.find(command => command.name === 'aws').rule_ids.push(...added.map(rule => rule.id));
  assert.deepEqual(JSON.parse(await read('commands.json')), inventory);
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/aws/${version}/pack.yml`).length, 1);
});

test('Shield admits the candidate and enforces its fixtures', {skip: !process.env.SHIELD_BINARY}, async () => {
  const path = name => fileURLToPath(new URL(name, directory));
  const shield = (command, ...args) => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', command, '--pack', path('pack.yml'), ...args],
      {encoding: 'utf8', timeout: 300_000, maxBuffer: 32 * 1024 * 1024});
    assert.ifError(result.error);
    return result;
  };
  const assertSuccess = result => assert.equal(result.status, 0, result.stdout + result.stderr);
  assertSuccess(shield('validate'));
  for (const file of await caseFileNames(directory)) assertSuccess(shield('test-pack', '--cases', path(file)));
});
