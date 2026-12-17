// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, grepReads, guide, previous, retained, ruleId, version, webSearchRelease} from '../../../src/packs/baseline/build-web-search.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const fixtureNames = ['cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json', 'cases-5.json', 'cases-6.json', 'cases-7.json'];

test('Baseline web search candidate is reproducible, adds only the search rule and retains signed artifacts', async () => {
  const publicDirectory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const entry = catalog.releases.find(row => row.id === 'canonic/baseline' && row.version === '0.21.6');
  assert.ok(entry, 'Missing published Baseline 0.21.6');
  const published = new URL('.', new URL(entry.path, publicDirectory));
  for (const name of ['pack.yml', 'README.md', ...retained]) assert.deepEqual(read(name, previous), read(name, published), name);
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  const oldCases = json('cases.json', previous).cases;
  const newCases = json('cases.json').cases;
  assert.equal(newCases.length, oldCases.length);
  const changed = newCases.filter((row, index) => JSON.stringify(row) !== JSON.stringify(oldCases[index]));
  assert.deepEqual(changed.map(row => [row.name, row.expected]), [...grepReads.keys()].map(name => [name, 'allow']));
  for (const [name, document] of Object.entries(await webSearchRelease())) assert.deepEqual(json(name), document, name);
  assert.equal(read('README.md').toString(), guide);
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => rule.id !== ruleId), old.rules);
  assert.deepEqual({...pack, version: old.version, rules: old.rules}, old);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtureNames]) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

// The fixtures expect Shield 0.70.2 or later and run unchanged, as the release checks them.
test(`Production Shield admits Baseline ${version} and checks all decision fixtures`,
  {skip: !process.env.SHIELD_BINARY}, () => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    for (const name of fixtureNames) {
      const cases = fileURLToPath(new URL(name, destination));
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack,
        '--cases', cases], {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.passed, true, name);
      assert.equal(report.cases.length, json(name).cases.length, name);
    }
  });
