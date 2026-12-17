// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { deleteLabelCasesFile as added, destination, githubDeleteLabelCases, githubDeleteLabelPack, previous, version } from '../../../src/packs/github/build-delete-label.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub deleteLabel candidate reproduces and retains the previous fixtures', async () => {
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of [...retained, 'LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json('pack.yml'), await githubDeleteLabelPack());
  assert.deepEqual(json(added), githubDeleteLabelCases());
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', added]) {
    assert.equal(validate(json(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

test('Shield evaluates deleteLabel and retains earlier GitHub decisions', { skip: !process.env.SHIELD_BINARY }, async () => {
  const baseline = path('../../../packs/canonic/baseline/0.21.8/pack.yml', import.meta.url);
  for (const [name, companions] of [
    ...await caseFileNames(destination).then(names => names.map(name => [name, []])),
    [added, ['--with-pack', baseline]],
  ]) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', path('pack.yml'), '--cases', path(name), ...companions],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, json(name).cases.length);
  }
});
