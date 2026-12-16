import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, gateShortProjectPack, previous, version} from '../../../src/packs/gate/build-short-project.mjs';
import {gateShortProjectCases} from '../../../src/packs/gate/short-project-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFile(new URL(name, root), 'utf8');

// Undo the candidate's `-C` additions to compare the rest with 0.2.23.
function withoutShort(node) {
  if (Array.isArray(node)) return node.filter(value => value !== '-C').map(withoutShort);
  if (!node || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => key !== '-C').map(([key, value]) => [key, withoutShort(value)]));
}

test('the candidate only adds the leading -C selector to 0.2.23', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const base = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual(pack, await gateShortProjectPack());
  const twins = pack.preconditions.filter(entry => entry.id.endsWith('-short'));
  assert.ok(twins.length > 0);
  for (const twin of twins) assert.deepEqual(twin.conditions.arguments.require_all.filter(name => name === '-C'), ['-C'], twin.id);
  // Grammars that already took `-C` after the operation keep it there.
  const restored = withoutShort({...pack, preconditions: pack.preconditions.filter(entry => !twins.includes(entry))});
  assert.deepEqual({...restored, version: base.version}, withoutShort(base));

  const retained = await caseFileNames(previous);
  const added = `cases-${retained.length + 1}.json`;
  assert.deepEqual(await caseFileNames(directory), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.equal(await read(name), await read(name, previous), name);
  assert.deepEqual(JSON.parse(await read(added)), gateShortProjectCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, gateShortProjectCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/gate/${version}/pack.yml`).length, 1);
});

test('Shield keeps every retained decision and checks the -C folder', {skip: !process.env.SHIELD_BINARY}, async () => {
  const path = name => fileURLToPath(new URL(name, directory));
  for (const file of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', path(file)],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
    assert.ifError(result.error);
    const failed = JSON.parse(result.stdout || '{}').cases?.filter(row => !row.passed);
    assert.equal(result.status, 0, `${file}: ${JSON.stringify(failed) ?? result.stdout}${result.stderr}`);
  }
});
