import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {caseFiles, confirmationRule, directory, guide, previous, retiredProtectionPack, retiredTool, version}
  from '../../../src/packs/baseline/build-retired-protection.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Baseline drops only protection_set from the Shield confirmation rule', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await retiredProtectionPack());
  assert.equal(pack.version, version);
  assert.equal(read('README.md'), guide());
  const old = json('pack.yml', previous);
  const tools = rule => rule.rules.find(({id}) => id === confirmationRule).conditions.tool.one_of;
  assert.ok(tools(old).includes(retiredTool));
  assert.ok(!tools(pack).includes(retiredTool));
  // Restoring the tool and the version gives back 0.21.22 exactly.
  const restored = structuredClone(pack);
  restored.version = old.version;
  tools(restored).splice(tools(old).indexOf(retiredTool), 0, retiredTool);
  assert.deepEqual(restored, old);
});

test('Baseline 0.21.23 keeps every 0.21.22 fixture, including the Ask for protection_set', async () => {
  const names = await caseFileNames(directory);
  assert.deepEqual(names, await caseFileNames(previous));
  assert.deepEqual((await caseFiles()).map(([name]) => name), names);
  for (const name of names) assert.equal(read(name), read(name, previous), name);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(read(name), read(name, previous), name);
  const retained = names.flatMap(name => json(name).cases ?? [])
    .filter(row => row.input?.kind === 'mcp' && row.input.tool === retiredTool);
  assert.ok(retained.length > 0);
  // Shield tools Baseline does not list ask, so the fixture's decision holds.
  for (const row of retained) assert.equal(row.expected?.decision ?? row.expected, 'ask', JSON.stringify(row));
});

test('The pending release lists Baseline 0.21.23 once', () => {
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('Shield admits the pack and retains every Baseline decision', {skip: !process.env.SHIELD_BINARY}, async () => {
  const admitted = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path('pack.yml')],
    {encoding: 'utf8', timeout: 60_000});
  assert.equal(admitted.status, 0, admitted.stdout + admitted.stderr);
  for (const name of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY,
      ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', path(name)],
      {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
    assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
  }
});
