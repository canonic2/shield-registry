import assert from 'node:assert/strict';
import test from 'node:test';
import {
  addedPreconditions, buildPack, caseFiles, commandIndex, directory, guide, newCliRules, previous, version,
} from '../../../src/packs/gate/build-interface-hardening.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';

test('Gate 0.4.2 hardens internal commands, branch delete, write boundaries and input exclusions', async () => {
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
  assert.deepEqual(
    pack.preconditions.slice(old.preconditions.length).map(gate => gate.id),
    addedPreconditions,
  );
  assert.deepEqual(
    pack.rules.slice(old.rules.length).map(rule => rule.id),
    newCliRules,
  );
  // Every CLI write rule checking --project also checks -C.
  for (const rule of pack.rules) {
    const opts = rule.requirements?.argument_paths?.options;
    if (opts?.['--project']?.path?.within?.root === 'write') {
      assert.deepEqual(opts['-C'], opts['--project'], rule.id);
    }
  }
});

test('Shield admits Gate 0.4.2 and decides every fixture',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
