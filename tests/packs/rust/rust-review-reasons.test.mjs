// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, guide, previous, reviewReason, rustCases, rustCommands, rustPack, sharedReason} from '../../../src/packs/rust/build-review-reasons.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Rust 0.2.5 reproduces, names each review and only adds registry reads', async () => {
  const prior = JSON.parse(read('pack.yml', previous));
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await rustPack());
  assert.deepEqual(JSON.parse(read('cases.json')), await rustCases());
  assert.deepEqual(JSON.parse(read('commands.json')), await rustCommands());
  assert.equal(read('README.md').toString(), await guide());
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  const validate = schemaValidator(schema);
  for (const doc of [pack, JSON.parse(read('cases.json'))]) assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  assert.ok(!pack.rules.some(rule => rule.reason === sharedReason));
  // Apart from reasons and guidance, earlier rules are unchanged.
  const added = pack.rules.filter(rule => rule.id.includes('cargo-registry-read'));
  assert.equal(added.length, 6);
  const kept = pack.rules.filter(rule => !added.includes(rule));
  assert.deepEqual(kept.map(({reason: _, guidance: __, ...rule}) => rule), prior.rules.map(({reason: _, guidance: __, ...rule}) => rule));
  // A cleanup, an override and an unlisted form each carry their own reason.
  const reason = id => pack.rules.find(rule => rule.id === id).reason;
  assert.equal(new Set(['cargo-clean', 'cargo-execution-overrides', 'cargo-unlisted', 'cargo-help-topic'].map(reason)).size, 4);
  assert.match(reason('toolchain-cargo-execution-overrides'), /--config/);
  assert.equal(reviewReason('local-rustup-run-cargo-unlisted').reason, reviewReason('cargo-unlisted').reason);
  const priorCases = JSON.parse(read('cases.json', previous)).cases;
  assert.deepEqual(JSON.parse(read('cases.json')).cases.slice(0, priorCases.length), priorCases);
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/rust/0.2.5/pack.yml').length, 1);
});

test('Shield decides every Rust 0.2.5 case', {skip: !process.env.SHIELD_BINARY}, t => {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
    fileURLToPath(new URL('pack.yml', destination)), '--cases', fileURLToPath(new URL('cases.json', destination))],
  {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, JSON.parse(read('cases.json')).cases.length);
  t.diagnostic(`Verified ${report.cases.length} Rust decisions.`);
});
