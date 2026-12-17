// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {candidate, nodePackPreviewRelease, previous} from '../../../src/packs/node/build-pack-preview.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {nodePackPreviewCases} from '../../../src/packs/node/pack-preview-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (directory, name) => readFile(new URL(name, directory), 'utf8');
const casesName = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

test('Node package preview release reproduces and preserves published rules and fixtures', async () => {
  const {pack, commands, readme} = await nodePackPreviewRelease();
  assert.deepEqual(JSON.parse(await read(candidate, 'pack.yml')), pack);
  assert.deepEqual(JSON.parse(await read(candidate, 'commands.json')), commands);
  assert.equal(await read(candidate, 'README.md'), readme);
  const oldPack = JSON.parse(await read(previous, 'pack.yml'));
  const {version, rules, ...metadata} = pack;
  assert.deepEqual({...metadata, version: oldPack.version, rules: rules.slice(0, -1)}, oldPack);
  assert.equal(rules.at(-1).agents, undefined);
  for (const name of await caseFileNames(previous)) {
    assert.equal(await read(candidate, name), await read(previous, name));
  }
  const fixtures = JSON.parse(await read(candidate, await casesName()));
  assert.deepEqual(fixtures.cases, nodePackPreviewCases);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  assert.equal(validate(fixtures), true, JSON.stringify(validate.errors));
});

test('Shield evaluates package preview boundaries alone and with Baseline', {skip: !process.env.SHIELD_BINARY}, async () => {
  const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.21.2/pack.yml', import.meta.url));
  const args = ['__internal', 'test-pack', '--pack', fileURLToPath(new URL('pack.yml', candidate)),
    '--cases', fileURLToPath(new URL(await casesName(), candidate)), '--json'];
  for (const extra of [[], ['--with-pack', baseline]]) {
    const result = spawnSync(process.env.SHIELD_BINARY, [...args, ...extra], {
      cwd: fileURLToPath(new URL('../../..', import.meta.url)), encoding: 'utf8', timeout: 30_000,
    });
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
    assert.equal(report.cases.length, nodePackPreviewCases.length);
  }
});
