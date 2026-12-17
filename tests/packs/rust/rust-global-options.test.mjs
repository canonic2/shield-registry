// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {acceptGlobalOptions, destination, guide, previous, rustCases, rustPack, withGlobalOptions} from '../../../src/packs/rust/build-global-options.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Rust 0.2.4 reproduces and only adds trailing global options', async () => {
  const prior = JSON.parse(read('pack.yml', previous));
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await rustPack());
  assert.deepEqual(JSON.parse(read('cases.json')), await rustCases());
  assert.equal(read('README.md').toString(), await guide());
  for (const name of ['commands.json', 'LICENSE']) assert.deepEqual(read(name), read(name, previous));
  const validate = schemaValidator(schema);
  for (const doc of [pack, JSON.parse(read('cases.json'))]) assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  assert.deepEqual(pack.rules.map(rule => rule.id), prior.rules.map(rule => rule.id));
  // Each rule differs from 0.2.3 only by the options added to its grammars.
  for (const [index, rule] of pack.rules.entries()) {
    assert.deepEqual(rule, withGlobalOptions(structuredClone(prior.rules[index])), rule.id);
  }
  const metadata = pack.rules.find(rule => rule.id === 'local-cargo-metadata').conditions.arguments;
  assert.ok(metadata.flags.includes('--quiet') && metadata.values.includes('--color'));
  const priorCases = JSON.parse(read('cases.json', previous)).cases;
  assert.deepEqual(JSON.parse(read('cases.json')).cases.slice(0, priorCases.length), priorCases);
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/rust/0.2.4/pack.yml').length, 1);
});

test('A trailing option with a rule-specific meaning is not redeclared', () => {
  const grammar = {kind: 'options', prefix: ['tree'], flags: ['-q'], values: [{name: '--color', match: {exact: 'never'}}],
    operands: false, leading: {flags: ['-q', '--quiet'], values: ['--color']}};
  assert.deepEqual(acceptGlobalOptions(grammar).values, [{name: '--color', match: {exact: 'never'}}]);
  assert.deepEqual(grammar.flags, ['-q', '--quiet']);
});

test('Shield decides every Rust 0.2.4 case', {skip: !process.env.SHIELD_BINARY}, t => {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
    fileURLToPath(new URL('pack.yml', destination)), '--cases', fileURLToPath(new URL('cases.json', destination))],
  {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, JSON.parse(read('cases.json')).cases.length);
  t.diagnostic(`Verified ${report.cases.length} Rust decisions.`);
});
