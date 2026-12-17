// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, hubLintPack, previous} from '../../../src/packs/hub/build-lint.mjs';
import {traceCases} from '../../../src/packs/hub/trace-cases.mjs';

const json = (name, root = directory) => JSON.parse(readFileSync(new URL(name, root)));

test('the same Hub candidate publishes trace reads without changing connection identity', async () => {
  const pack = json('pack.yml');
  assert.equal(pack.version, '0.1.29');
  assert.deepEqual(pack, await hubLintPack());
  const {permissions, ...integration} = pack.mcp_integrations.hub;
  const {permissions: previousPermissions, ...previousIntegration} = json('pack.yml', previous).mcp_integrations.hub;
  assert.deepEqual(integration, previousIntegration);
  assert.deepEqual(permissions, {...previousPermissions, lint: 'allow', trace_list: 'allow', trace_show: 'allow'});
  assert.deepEqual(pack.rules.find(rule => rule.id === 'trace-all-projects').decision,
    {loose: 'ask', recommended: 'ask', strict: 'ask'});
  assert.deepEqual(pack.rules.find(rule => rule.id === 'trace-prune-apply').decision,
    {loose: 'allow', recommended: 'allow', strict: 'ask'});
});

test('Shield decides trace reads, retention, malformed inputs, transports and tagged prompt files',
  {skip: !process.env.SHIELD_BINARY}, () => {
    const temporary = mkdtempSync(join(tmpdir(), 'hub-trace-pack-'));
    try {
      const cases = join(temporary, 'cases.json');
      writeFileSync(cases, JSON.stringify(traceCases));
      const result = spawnSync(process.env.SHIELD_BINARY,
        ['__internal', 'test-pack', '--pack', fileURLToPath(new URL('pack.yml', directory)), '--cases', cases],
        {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0,
        JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.cases.length, traceCases.cases.length);
    } finally {
      rmSync(temporary, {recursive: true, force: true});
    }
  });
