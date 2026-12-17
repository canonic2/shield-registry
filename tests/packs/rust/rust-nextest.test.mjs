// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, guide, previous, rustCases, rustPack} from '../../../src/packs/rust/build-nextest.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {publishedCatalog} from '../../../test-support/published-catalog.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Rust Nextest rules extend the signed baseline without rewriting it', async () => {
  const directory = new URL('../../../public/', import.meta.url);
  const catalog = await publishedCatalog();
  const published = (catalog.releases ?? catalog.packs).find(row => row.path === 'packs/canonic/rust/0.2.2/pack.yml');
  assert.ok(published, 'authenticated Rust 0.2.2 baseline');
  for (const name of ['pack.yml', 'cases.json', 'README.md', 'LICENSE', 'commands.json'])
    assert.deepEqual(read(name, previous), read(name, new URL('.', new URL(published.path, directory))));
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/rust/0.2.3/pack.yml').length, 1);

  const prior = JSON.parse(read('pack.yml', previous));
  const pack = JSON.parse(read('pack.yml'));
  const cases = JSON.parse(read('cases.json'));
  assert.deepEqual(pack, await rustPack());
  assert.deepEqual(cases, await rustCases());
  assert.equal(read('README.md').toString(), await guide());
  const validate = schemaValidator(schema);
  for (const doc of [pack, cases]) assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  assert.deepEqual(pack.rules.map(rule => rule.id), prior.rules.map(rule => rule.id));
  for (const [index, rule] of pack.rules.entries()) {
    const old = prior.rules[index];
    assert.deepEqual(rule.decision, old.decision, rule.id);
    assert.deepEqual(rule.on_unmet, old.on_unmet, rule.id);
    assert.deepEqual(rule.requirements?.argument_paths?.options, old.requirements?.argument_paths?.options, rule.id);
    assert.deepEqual(rule.requirements?.argument_paths?.operands, old.requirements?.argument_paths?.operands, rule.id);
  }
});

test('Shield applies the shared Nextest grammar and its execution boundaries in every profile',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
      fileURLToPath(new URL('pack.yml', destination)), '--cases', fileURLToPath(new URL('cases.json', destination))],
    {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, JSON.parse(read('cases.json')).cases.length);
    t.diagnostic(`Verified ${report.cases.length} Rust decisions.`);
  });
