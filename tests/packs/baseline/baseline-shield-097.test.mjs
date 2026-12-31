import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addedIntegrations, buildPack, caseFiles, commandIndex, directory, guide, previous, retiredTool, version,
} from '../../../src/packs/baseline/build-shield-097.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

test('Baseline 0.21.32 updates Shield MCP surfaces, retires protection_set and syncs commands.json', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  const catalog = await publishedCatalog();
  assert.ok(catalog.releases.some(row => row.id === pack.id && row.version === old.version));
  await assertRelease({
    directory,
    pack,
    guide: guide(),
    files: await caseFiles(),
    commands: await commandIndex(),
  });
  assert.equal(pack.version, version);
  for (const name of addedIntegrations) {
    assert.ok(Object.hasOwn(pack.mcp_integrations, name), name);
  }
  const confirmation = pack.rules.find(rule => rule.id === 'shield-mcp-confirmation');
  assert.equal(confirmation.conditions.tool.one_of.includes(retiredTool), false);
});

test('Shield admits Baseline 0.21.32 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
