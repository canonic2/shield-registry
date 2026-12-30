import assert from 'node:assert/strict';
import test from 'node:test';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {directory, previous, buildPack, buildInventory, caseFiles, guide} from '../../../src/packs/testrun/build-self-update.mjs';

test('self-update asks for testrun update across every installation without changing existing policy', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  const catalog = await publishedCatalog();
  assert.ok(catalog.releases.some(row => row.id === pack.id && row.version === old.version));
  await assertRelease({
    directory,
    pack,
    guide: guide(),
    files: await caseFiles(),
    commands: JSON.stringify(await buildInventory(), null, 2) + '\n',
  });
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -3)}, old);
  const oldCommands = json('commands.json', previous);
  const newCommands = json('commands.json', directory);
  assert.deepEqual(
    {...newCommands, commands: newCommands.commands.map(entry => ({...entry, rule_ids: entry.rule_ids.slice(0, -3)}))},
    oldCommands,
  );
});

test('Shield admits the pack and checks the self-update and retained fixtures',
  {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
