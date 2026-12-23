import assert from 'node:assert/strict';
import test from 'node:test';
import {addedRules, caseFiles, directory, guide, inventory, previous, workingScriptsPack} from '../../../src/packs/node/build-working-scripts.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('the candidate only extends the script rules of 0.7.0 to approved write folders', async () => {
  const pack = await workingScriptsPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  const old = json('pack.yml', previous);
  const retained = pack.rules.slice(0, old.rules.length);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), addedRules);
  assert.deepEqual(retained.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index])).map(rule => rule.id),
    ['node-project-script']);
  assert.deepEqual({...pack, version: null, engines: null, rules: null}, {...old, version: null, engines: null, rules: null});
  // Only existing files in a folder the agent may write get execution trust.
  const trusted = pack.rules.find(rule => rule.id === 'node-trusted-working-script');
  assert.equal(trusted.conditions.cwd.within.root, 'write');
  assert.equal(trusted.conditions.argument_paths.operands.kind, 'file');
  assert.equal(trusted.conditions.argument_paths.operands.path.within.root, 'write');
  assert.deepEqual(json('commands.json', directory), await inventory());
});

test('Shield decides every fixture', {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
