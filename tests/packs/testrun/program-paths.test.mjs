import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addedPreconditions, buildInventory, buildPack, caseFiles, directory, guide, previous, version,
} from '../../../src/packs/testrun/build-program-paths.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

test('Testrun 0.3.3 checks suite config, program connect paths and connect/act option values', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  const catalog = await publishedCatalog();
  assert.ok(catalog.releases.some(row => row.id === pack.id && row.version === old.version));
  await assertRelease({
    directory,
    pack,
    guide: guide(),
    files: await caseFiles(),
    commands: await buildInventory(),
  });
  assert.equal(pack.version, version);
  assert.deepEqual(
    pack.preconditions.slice(old.preconditions.length).map(check => check.id).sort(),
    [...addedPreconditions].sort(),
  );
  for (const id of ['path-project_start-root', 'path-project_start-project']) {
    const field = id.endsWith('-root') ? '/root' : '/project';
    const rule = pack.rules.find(entry => entry.id === id);
    assert.deepEqual(rule.requirements.field_paths[field].path.within, {root: 'write'}, id);
  }
});

test('Shield admits Testrun 0.3.3 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
