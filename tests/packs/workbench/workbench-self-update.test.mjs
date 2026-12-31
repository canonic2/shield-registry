import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addedPreconditions, buildPack, caseFiles, directory, guide, launcher, previous, version,
} from '../../../src/packs/workbench/build-self-update.mjs';
import {selfUpdateCases} from '../../../src/packs/workbench/self-update-cases.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

test('Workbench 0.5.3 adds update, manager private, mcp worker and standalone path coverage', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  const catalog = await publishedCatalog();
  assert.ok(catalog.releases.some(row => row.id === pack.id && row.version === old.version));
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(pack.version, version);
  assert.equal(pack.mcp_integrations.workbench.fields['/command'].text.regex, launcher);
  assert.deepEqual(
    pack.preconditions.slice(old.preconditions.length).map(check => check.id),
    addedPreconditions,
  );
  assert.equal(pack.rules.length, old.rules.length);
  assert.equal(selfUpdateCases.cases.length > 0, true);
});

test('Shield admits Workbench 0.5.3 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
