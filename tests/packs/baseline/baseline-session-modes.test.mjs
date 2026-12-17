// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';
import {destination, guide, previous, retained, ruleIds, sessionModeRelease, version} from '../../../src/packs/baseline/build-session-modes.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const fixtureNames = ['cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json', 'cases-5.json', 'cases-6.json'];

test('Baseline session mode candidate is reproducible, adds only the mode rules and retains signed artifacts', async () => {
  const publicDirectory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(row => row.id === 'canonic/baseline' && row.version === '0.21.5');
  assert.ok(entry, 'Missing published Baseline 0.21.5');
  const published = new URL('.', new URL(entry.path, publicDirectory));
  for (const name of ['pack.yml', 'README.md', ...retained]) assert.deepEqual(read(name, previous), read(name, published), name);
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  for (const [name, document] of Object.entries(await sessionModeRelease())) assert.deepEqual(json(name), document, name);
  assert.equal(read('README.md').toString(), guide);
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => !ruleIds.includes(rule.id)), old.rules);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  const inspection = old.rules.find(rule => rule.id === 'shield-mcp-inspection').conditions.server;
  for (const id of ruleIds) assert.deepEqual(pack.rules.find(rule => rule.id === id).conditions.server, inspection, id);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtureNames]) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('Production Shield admits Baseline 0.21.6 and checks all decision fixtures',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    for (const name of fixtureNames) {
      const cases = baselinePreviewCasesPath(t, fileURLToPath(new URL(name, destination)));
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack,
        '--cases', cases], {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.passed, true, name);
      assert.equal(report.cases.length, json(name).cases.length, name);
    }
  });
