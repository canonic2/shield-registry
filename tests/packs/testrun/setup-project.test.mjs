// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {directory, guide, previous, setupProjectPack, version} from '../../../src/packs/testrun/build-setup-project.mjs';
import {setupCases} from '../../../src/packs/testrun/setup-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));

test('the candidate adds only setup project checks and keeps every earlier artifact', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await setupProjectPack());
  const earlier = json('pack.yml', previous);
  const added = pack.rules.filter(rule => !earlier.rules.some(old => old.id === rule.id));
  assert.deepEqual(added.map(rule => rule.id).sort(), ['', 'local-', 'home-'].flatMap(prefix =>
    ['setup', 'mcp-setup'].flatMap(name => [`${prefix}cli-${name}-paths`, `${prefix}cli-${name}-preview-paths`])).sort());
  assert.deepEqual({...pack, version: earlier.version, rules: pack.rules.filter(rule => !added.includes(rule))}, earlier);
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...fixtures, `cases-${fixtures.length + 1}.json`]);
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    assert.deepEqual(read(file), read(file, previous), file);
  assert.deepEqual(json(`cases-${fixtures.length + 1}.json`), setupCases);
  const validate = schemaValidator(schema);
  for (const doc of [pack, setupCases]) assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/testrun/${version}/pack.yml`).length, 1);
});

// Local releases supply Shield. CI runs the checks above.
test('production Shield admits the candidate and passes every case', {skip: !process.env.SHIELD_BINARY}, async () => {
  const pack = fileURLToPath(new URL('pack.yml', directory));
  const shield = extra => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...extra],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  };
  shield(['validate', '--pack', pack]);
  for (const file of await caseFileNames(directory))
    shield(['test-pack', '--pack', pack, '--cases', fileURLToPath(new URL(file, directory))]);
});
