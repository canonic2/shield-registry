// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {baselineShieldHelpPack, destination, guide, previous} from '../../../src/packs/baseline/build-shield-help.mjs';
import {shieldHelpCases} from '../../../src/packs/baseline/shield-help-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (file, directory = destination) => readFile(new URL(file, directory), 'utf8');
const fixtures = await caseFileNames(previous);
const added = `cases-${fixtures.length + 1}.json`;

test('Baseline help release reproduces and retains its signed predecessor assets', async () => {
  const pack = JSON.parse(await read('pack.yml'));
  const old = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual(pack, await baselineShieldHelpPack());
  assert.deepEqual(pack.rules.filter(rule => rule.id !== 'shield-help'),
    old.rules.filter(rule => rule.id !== 'shield-help'));
  const fixture = JSON.parse(await read(added));
  assert.deepEqual(fixture, shieldHelpCases());
  assert.deepEqual(await caseFileNames(destination), [...fixtures, added]);
  for (const file of ['LICENSE', 'commands.json', ...fixtures]) {
    assert.equal(await read(file), await read(file, previous), file);
  }
  assert.equal(await read('README.md'), guide);
  const manifest = JSON.parse(await readFile(new URL('../../../release.json', import.meta.url), 'utf8'));
  assert.equal(manifest.packs.filter(file => file === `packs/${pack.id}/${pack.version}/pack.yml`).length, 1);
  const validate = schemaValidator(schema);
  for (const document of [pack, fixture]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
});

test('Shield admits Baseline and checks help selectors without opening admin commands',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    const options = {encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024};
    const admission = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', pack], options);
    assert.ifError(admission.error);
    assert.equal(admission.status, 0, admission.stdout + admission.stderr);
    for (const file of [...fixtures, added]) {
      const result = spawnSync(process.env.SHIELD_BINARY,
        ['__internal', 'test-pack', '--pack', pack, '--cases', fileURLToPath(new URL(file, destination))], options);
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.cases.length, JSON.parse(await read(file)).cases.length);
    }
  });
