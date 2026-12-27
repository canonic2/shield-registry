import assert from 'node:assert/strict';
import test from 'node:test';
import {caseFiles, directory, guide, previous, ruleId, sortOutputPack} from '../../../src/packs/baseline/build-sort-output.mjs';
import {baselineFixtures} from '../../../test-support/published-baseline-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('the candidate only allows the checked sort output of 0.21.26', async () => {
  const pack = await sortOutputPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index]))
    .map(rule => [rule.id, rule.decision]), [[ruleId, 'allow']]);
  assert.deepEqual({...pack, version: null, rules: null}, {...old, version: null, rules: null});
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
});

test('Shield decides every fixture', {skip: !process.env.SHIELD_BINARY}, t => assertShieldFixtures(directory, file => baselineFixtures(t, file)));
