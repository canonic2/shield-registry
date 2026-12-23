import assert from 'node:assert/strict';
import test from 'node:test';
import {caseFiles, directory, guide, inventory, previous, schemaChecksPack} from '../../../src/packs/prisma/build-schema-checks.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('the candidate only adds schema checks to 0.2.0', async () => {
  const pack = await schemaChecksPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.deepEqual({...pack, version: null, capabilities: null, rules: null}, {...old, version: null, capabilities: null, rules: null});
  const added = pack.rules.slice(old.rules.length);
  assert.equal(added.length, 33);
  // No added rule accepts an option that reaches a database or loads another configuration.
  for (const {conditions: {arguments: {flags, values}}, id} of added)
    assert.deepEqual([...flags, ...values].filter(name => /url|migrations|config|datasource|sql|watch/.test(name)), [], id);
  assert.deepEqual(json('commands.json', directory), await inventory());
});

test('Shield decides every fixture', {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
