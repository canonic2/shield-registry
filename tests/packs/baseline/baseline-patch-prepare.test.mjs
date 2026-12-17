// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';
import {destination, fixture, guide, patchPrepareRelease, previous, retained, ruleIds, version} from '../../../src/packs/baseline/build-patch-prepare.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));

test('Baseline patch_prepare candidate is reproducible, adds only its rule and retains signed artifacts', async () => {
  for (const name of await retained()) assert.deepEqual(read(name), read(name, previous), name);
  for (const [name, document] of Object.entries(await patchPrepareRelease())) assert.deepEqual(json(name), document, name);
  assert.equal(read('README.md').toString(), guide);
  assert.deepEqual(await caseFileNames(destination), [...await caseFileNames(previous), fixture]);

  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => !ruleIds.includes(rule.id)), old.rules);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  const inspection = old.rules.find(rule => rule.id === 'shield-mcp-inspection').conditions.server;
  assert.deepEqual(pack.rules.find(rule => rule.id === ruleIds[0]).conditions.server, inspection);

  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', fixture]) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('Production Shield admits Baseline 0.21.17 and checks the patch_prepare fixtures',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    const cases = baselinePreviewCasesPath(t, fileURLToPath(new URL(fixture, destination)));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
      {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, json(fixture).cases.length);
  });
