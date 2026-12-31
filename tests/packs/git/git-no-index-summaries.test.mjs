import assert from 'node:assert/strict';
import test from 'node:test';
import {buildPack, caseFiles, changedGates, directory, guide, previous, version}
  from '../../../src/packs/git/build-no-index-summaries.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('Git 0.15.2 only updates no-index-stat-files preconditions for summary flags', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
  const old = json('pack.yml', previous);
  const changed = new Set(changedGates);
  assert.deepEqual(pack.rules, old.rules);
  assert.deepEqual(
    pack.preconditions.filter(gate => !changed.has(gate.id)),
    old.preconditions.filter(gate => !changed.has(gate.id)),
  );
  assert.equal(pack.version, version);
});

test('Shield admits Git 0.15.2 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
