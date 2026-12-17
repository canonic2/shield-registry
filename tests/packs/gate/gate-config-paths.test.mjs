// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {destination, gateConfigPack, previous} from '../../../src/packs/gate/build-config-paths.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {gateConfigPathCases, retainedGateConfigRefusals} from '../../../src/packs/gate/config-path-cases.mjs';

const read = (name, directory = destination) => readFile(new URL(name, directory), 'utf8');
const packPath = fileURLToPath(new URL('pack.yml', destination));

test('Gate config checks extend the published pack and retain its fixtures', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  assert.deepEqual(pack, await gateConfigPack());
  const old = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual({...pack, version: old.version, preconditions: pack.preconditions.slice(0, -2)}, old);
  const historical = await caseFileNames(previous);
  const addition = `cases-${historical.length + 1}.json`;
  assert.deepEqual(await caseFileNames(destination), [...historical, addition]);
  for (const name of ['LICENSE', 'commands.json']) {
    assert.equal(await read(name), await read(name, previous), name);
  }
  const refused = new Set(retainedGateConfigRefusals);
  for (const name of historical) {
    const fixture = JSON.parse(await read(name, previous));
    for (const row of fixture.cases) if (refused.delete(row.name)) row.expected = 'deny';
    assert.deepEqual(JSON.parse(await read(name)), fixture);
  }
  assert.equal(refused.size, 0);
  assert.deepEqual(JSON.parse(await read(addition)), gateConfigPathCases);
});

test('Shield admits Gate and checks explicit CLI and MCP configuration paths', {skip: !process.env.SHIELD_BINARY}, async t => {
  const shield = process.env.SHIELD_BINARY;
  const run = (args, cwd) => {
    const result = spawnSync(shield, ['__internal', ...args], {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
    assert.ifError(result.error);
    return result;
  };
  const admission = run(['validate', '--pack', packPath]);
  assert.equal(admission.status, 0, admission.stderr + admission.stdout);
  for (const name of await caseFileNames(destination)) {
    const result = run(['test-pack', '--pack', packPath, '--cases', fileURLToPath(new URL(name, destination))]);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, name + result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
  }
  // The fixture runner's root is the invoking project, so this host path is
  // supplied at test time; the source fixture stays portable.
  const owner = await mkdtemp(join(tmpdir(), 'gate-config-paths-'));
  t.after(() => rm(owner, {recursive: true, force: true}));
  const config = join(owner, 'gate.yml');
  await writeFile(config, 'repositories: {}\n');
  const cases = gateConfigPathCases.cases.filter(row => row.name.startsWith('mcp-config-omitted-')).map(row => ({
    ...row, input: {...row.input, arguments: {config}},
  }));
  const fixture = join(owner, 'cases.json');
  await writeFile(fixture, JSON.stringify({schema_version: 1, cases}));
  const checked = run(['test-pack', '--pack', packPath, '--cases', fixture], owner);
  assert.equal(checked.status, 0, checked.stderr + checked.stdout);
});
