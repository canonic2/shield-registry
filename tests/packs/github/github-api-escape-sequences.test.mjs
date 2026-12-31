import assert from 'node:assert/strict';
import test from 'node:test';
import {buildPack, caseFiles, changedRules, directory, guide, previous, version}
  from '../../../src/packs/github/build-api-escape-sequences.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('GitHub 0.11.34 only allows --allow-escape-sequences on api-read rules and cli-api preconditions', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
  const old = json('pack.yml', previous);
  const changed = new Set(changedRules);
  for (const id of changedRules) {
    const before = old.rules.find(rule => rule.id === id);
    const after = pack.rules.find(rule => rule.id === id);
    assert.deepEqual(after.conditions.arguments.forbid,
      before.conditions.arguments.forbid.filter(name => name !== '--allow-escape-sequences'));
  }
  const unchangedRules = policy => policy.rules.filter(rule => !changed.has(rule.id));
  assert.deepEqual(unchangedRules(pack), unchangedRules(old));
  assert.equal(pack.version, version);
});

test('Shield admits GitHub 0.11.34 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
