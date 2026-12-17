// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {casesFile, cfInventory, cfPack, directory, previous, version} from '../../src/packs/cloudflare/build-cf.mjs';
import {cfCases} from '../../src/packs/cloudflare/cf-cases.mjs';
import {discoveryCommands} from '../../src/packs/cloudflare/policy.mjs';
import {caseFileNames} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../src/validation/shield-fixtures.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = name => fileURLToPath(new URL(name, directory));

test('Cloudflare cf adds rules and keeps the rules of 0.1.1', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await cfPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, pack.rules.length);
  assert.deepEqual({...pack, version: old.version, description: old.description, rules: old.rules}, old);
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await cfInventory());
  const inventoried = new Set(inventory.commands.flatMap(command => command.rule_ids));
  for (const rule of pack.rules) assert.ok(inventoried.has(rule.id), rule.id);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await casesFile()]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), cfCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, cfCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/cloudflare/${version}/pack.yml`).length, 1);
  // Cloud Foundry also installs `cf`, so that name alone suggests nothing.
  assert.deepEqual(manifest.commands['canonic/cloudflare'], discoveryCommands);
  assert.ok(!discoveryCommands.includes('cf'));
});

test('Shield decides cf and retains Wrangler and cloudflared decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = await caseFileNames(directory);
  const report = runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), files.map(path));
  assert.equal(report.count, files.reduce((count, name) => count + json(name).cases.length, 0));
});
