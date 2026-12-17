// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, gateTrackedRemovalPack, previous, version} from '../../../src/packs/gate/build-tracked-removal.mjs';
import {gateTrackedRemovalCases} from '../../../src/packs/gate/tracked-removal-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');
const removalRules = ['rm-working-files', 'rm-cached', 'rm-no-paths', 'rm-help'];

test('the candidate adds tracked removal and retains the published Gate policy and fixtures', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const base = JSON.parse(await read('pack.yml', previous));
  assert.equal(pack.version, version);
  assert.deepEqual(pack, await gateTrackedRemovalPack());
  assert.deepEqual(pack.rules.slice(-removalRules.length).map(rule => rule.id), removalRules);
  assert.deepEqual({...pack, version: base.version, rules: pack.rules.slice(0, -removalRules.length),
    preconditions: pack.preconditions.slice(0, -1)}, base);
  const previousCases = await caseFileNames(previous);
  const newCaseFile = `cases-${previousCases.length + 1}.json`;
  assert.deepEqual(await caseFileNames(directory), [...previousCases, newCaseFile]);
  for (const name of ['LICENSE', ...previousCases])
    assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(JSON.parse(await read(newCaseFile)), gateTrackedRemovalCases);
  const inventory = JSON.parse(await read('commands.json', previous));
  inventory.commands.find(command => command.name === 'gate').rule_ids.push(...removalRules);
  assert.deepEqual(JSON.parse(await read('commands.json')), inventory);
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/gate/${version}/pack.yml`).length, 1);
});

test('Shield admits the candidate and enforces tracked removal decisions', {skip: !process.env.SHIELD_BINARY}, async t => {
  const path = name => fileURLToPath(new URL(name, directory));
  const shield = (command, ...args) => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', command, '--pack', path('pack.yml'), ...args],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    return result;
  };
  const assertSuccess = result => assert.equal(result.status, 0, result.stdout + result.stderr);
  assertSuccess(shield('validate'));
  for (const file of await caseFileNames(directory)) assertSuccess(shield('test-pack', '--cases', path(file)));

  const temp = await mkdtemp(join(tmpdir(), 'gate-removal-transport-'));
  t.after(() => rm(temp, {recursive: true, force: true}));
  const malformed = structuredClone(gateTrackedRemovalCases.cases.find(row => row.name === 'gate-mcp-docs-strict'));
  malformed.mcp.gate.transport.args.push('--project', '/outside/acme');
  const fixture = join(temp, 'cases.json');
  await writeFile(fixture, JSON.stringify({schema_version: 1, cases: [malformed]}));
  const rejected = shield('test-pack', '--cases', fixture);
  assert.equal(rejected.status, 2, rejected.stdout + rejected.stderr);
  assert.match(rejected.stdout, /connection does not match its pack integration/);
});
