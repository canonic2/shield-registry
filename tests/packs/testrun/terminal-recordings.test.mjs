import assert from 'node:assert/strict';
import test from 'node:test';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {directory, previous, buildPack, caseFiles, guide} from '../../../src/packs/testrun/build-terminal-recordings.mjs';

test('rendering adds recording read checks to each installation without changing existing policy', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  const catalog = await publishedCatalog();
  assert.ok(catalog.releases.some(row => row.id === pack.id && row.version === old.version));
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.deepEqual({...pack, version: old.version, preconditions: pack.preconditions.slice(0, -3)}, old);
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
});

test('Shield admits the pack and checks the recording and retained fixtures',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
