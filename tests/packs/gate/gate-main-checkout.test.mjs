// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, gateMainCheckoutPack, metadataTools, previous, version} from '../../../src/packs/gate/build-main-checkout-reads.mjs';
import {gateMainCheckoutCases} from '../../../src/packs/gate/main-checkout-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');

test('the candidate only adds main checkout acceptance to 0.2.22', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const base = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual(pack, await gateMainCheckoutPack());
  const restored = structuredClone(pack);
  const accepting = restored.rules.filter(rule => rule.requirements?.field_paths?.['/project']?.accept);
  for (const rule of accepting) {
    assert.ok(metadataTools.includes(rule.conditions.tool), rule.id);
    delete rule.requirements.field_paths['/project'].accept;
  }
  // Every rule that checks the project of an accepting tool has to opt in.
  assert.deepEqual(accepting.map(rule => rule.id), base.rules.filter(rule => metadataTools.includes(rule.conditions.tool)
    && rule.requirements?.field_paths?.['/project']).map(rule => rule.id));
  restored.preconditions.find(entry => entry.id === 'mcp-project').requires_any.splice(1);
  assert.deepEqual({...restored, version: base.version, capabilities: base.capabilities}, base);
  assert.deepEqual(pack.capabilities.filter(name => !base.capabilities.includes(name)), ['field-path-main-checkout-v1']);

  const retained = await caseFileNames(previous);
  const added = `cases-${retained.length + 1}.json`;
  assert.deepEqual(await caseFileNames(directory), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(JSON.parse(await read(added)), gateMainCheckoutCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, gateMainCheckoutCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/gate/${version}/pack.yml`).length, 1);
});

test('Shield keeps every retained decision and asks for unverified checkouts', {skip: !process.env.SHIELD_BINARY}, async () => {
  const path = name => fileURLToPath(new URL(name, directory));
  for (const file of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', path(file)],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
    assert.ifError(result.error);
    const failed = JSON.parse(result.stdout || '{}').cases?.filter(row => !row.passed);
    assert.equal(result.status, 0, `${file}: ${JSON.stringify(failed) ?? result.stdout}${result.stderr}`);
  }
});
