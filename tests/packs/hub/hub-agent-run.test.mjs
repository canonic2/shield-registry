// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, hubAgentRunPack, previous } from '../../../src/packs/hub/build-agent-run.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { hubAgentRunCases } from '../../../src/packs/hub/agent-run-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Hub agent-run pack preserves published decisions and fixtures', async () => {
  const pack = JSON.parse(read('pack.yml'));
  const baseline = JSON.parse(read('pack.yml', previous));
  assert.deepEqual(pack, await hubAgentRunPack());
  const added = pack.rules.find(rule => rule.id === 'mcp-agent_run');
  const legacy = baseline.rules.find(rule => rule.id === 'mcp-agent_run_relay');
  assert.deepEqual(added, { ...legacy, id: 'mcp-agent_run', conditions: { ...legacy.conditions, tool: 'agent_run' } });
  assert.deepEqual(pack.rules.find(rule => rule.id === legacy.id), legacy);

  const prior = await caseFileNames(previous);
  const fixtures = await caseFileNames(destination);
  const addedFixture = `cases-${prior.length + 1}.json`;
  assert.deepEqual(fixtures, [...prior, addedFixture]);
  for (const name of ['LICENSE', 'commands.json', ...prior]) {
    assert.deepEqual(read(name), read(name, previous), name);
  }
  assert.deepEqual(JSON.parse(read(addedFixture)), hubAgentRunCases);

  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtures]) {
    assert.equal(validate(JSON.parse(read(name))), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.ok(manifest.packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield evaluates the current and retained Hub MCP names across profiles',
  { skip: !process.env.SHIELD_BINARY }, async () => {
  const pack = fileURLToPath(new URL('pack.yml', destination));
  for (const name of await caseFileNames(destination)) {
    const cases = fileURLToPath(new URL(name, destination));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
      { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, JSON.parse(read(name)).cases.length);
  }
});

test('the selected Hub exposes exactly one agent-run name the pack allows',
  { skip: !process.env.HUB_BINARY }, () => {
  const result = spawnSync(process.env.HUB_BINARY, ['mcp', 'serve', '--check'], { encoding: 'utf8', timeout: 10000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const { tools } = JSON.parse(result.stdout);
  assert.equal(tools.filter(tool => tool === 'agent_run' || tool === 'agent_run_relay').length, 1);
});
