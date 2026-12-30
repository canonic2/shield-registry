import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline} from '../../../src/packs/baseline/build-text-filters.mjs';
import {
  buildPack, caseFiles, cases, commandIndex, directory, guide, newCliRules, previous, updateCases, version,
} from '../../../src/packs/gate/build-leased-push-destination.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only MCP leased-push destination and gate update rules and preconditions change', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide(), commands: await commandIndex()});
  const old = json('pack.yml', previous);
  const changedRules = [
    'mcp-push-force-with-lease', 'mcp-push-force-with-lease-destination', 'mcp-push-force-with-lease-refspec',
    ...newCliRules,
  ];
  const changedGates = [
    'mcp-push-force-with-lease-destination-project-boundary', 'mcp-push-force-with-lease-target', 'update-install',
  ];
  const unchangedRules = policy => policy.rules.filter(rule => !changedRules.includes(rule.id));
  const unchangedGates = policy => policy.preconditions.filter(gate => !changedGates.includes(gate.id));
  assert.deepEqual(
    {...pack, rules: unchangedRules(pack), preconditions: unchangedGates(pack)},
    {...old, version, rules: unchangedRules(old), preconditions: unchangedGates(old)},
  );
  const target = pack.preconditions.find(gate => gate.id === 'mcp-push-force-with-lease-target');
  assert.equal(target.requires_any.length, 2);
  assert.match(target.on_unmet.message, /branch or destination_branch/);
  const update = pack.preconditions.find(gate => gate.id === 'update-install');
  assert.equal(update.requires_any.length, 3);
  assert.match(update.on_unmet.message, /replace the installed Gate executable/);
});

test('Shield decides every Gate fixture', {skip}, () => assertShieldFixtures(directory));

test('MCP leased-push destination and gate update cases hold with Baseline installed', {skip}, async () => {
  const files = (await caseFiles()).slice(-2).map(([file]) => fileURLToPath(new URL(file, directory)));
  const {count} = runShieldFixtures(
    process.env.SHIELD_BINARY,
    fileURLToPath(new URL('pack.yml', directory)),
    files,
    {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
  );
  assert.equal(count, cases.cases.length + updateCases.cases.length);
});
