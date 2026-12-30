import assert from 'node:assert/strict';
import test from 'node:test';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {buildPack, caseFiles, directory, guide, previous, version} from '../../../src/packs/python/build-basedpyright-module.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only python-module changes in Python 0.3.1', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
  const old = json('pack.yml', previous);
  const mod = policy => policy.rules.find(rule => rule.id === 'python-module');
  assert.deepEqual(mod(pack).conditions.arguments.prefix[1].one_of,
    [...mod(old).conditions.arguments.prefix[1].one_of, 'basedpyright']);
  assert.deepEqual(mod(pack).requirements.argument_paths.grammar.prefix[1].one_of,
    [...mod(old).requirements.argument_paths.grammar.prefix[1].one_of, 'basedpyright']);
  const unchanged = policy => policy.rules.filter(rule => rule.id !== 'python-module');
  assert.deepEqual({...pack, rules: unchanged(pack)}, {...old, version, rules: unchanged(old)});
});

test('Shield decides every Python fixture', {skip}, () => assertShieldFixtures(directory));

test('python -m basedpyright is allowed with Baseline installed', {skip: skip || process.platform === 'win32'}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['python', directory, version]]);
  assert.equal(decide('.venv/bin/python -m basedpyright src').decision, 'allow');
  assert.equal(decide('python3 -m basedpyright src').decision, 'allow');
  assert.equal(decide('.venv/bin/python -m basedpyright /outside/src').decision, 'ask');
  assert.equal(decide('.venv/bin/python -m http.server').decision, 'ask');
});
