// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, previous, rustVerifiedBuildOutputPack } from '../../../src/packs/rust/build-verified-build-output.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const buildRule = pack => pack.rules.find(rule => rule.id === 'project-build-output');

test('Rust release reproduces and executable location rules cannot grant Allow', async t => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await rustVerifiedBuildOutputPack());
  const old = JSON.parse(read('pack.yml', previous));
  assert.deepEqual(pack.rules.filter(rule => rule.id !== 'project-build-output'),
    old.rules.filter(rule => rule.id !== 'project-build-output'));
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const invalid = structuredClone(pack);
  buildRule(invalid).decision = {loose: 'allow', recommended: 'allow', strict: 'ask'};
  assert.equal(validate(invalid), false);
  if (process.env.SHIELD_BINARY) {
    const folder = mkdtempSync(join(tmpdir(), 'rust-executable-location-admission-'));
    t.after(() => rmSync(folder, {recursive: true, force: true}));
    const candidate = join(folder, 'pack.json');
    writeFileSync(candidate, JSON.stringify(invalid));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', candidate],
      {encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stdout + result.stderr, /executable.location.*(?:allow|ask|deny)/i);
  }
  buildRule(invalid).decision = 'ask';
  invalid.capabilities = invalid.capabilities.filter(name => name !== 'executable-location-v1');
  assert.equal(validate(invalid), false);
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    assert.deepEqual(read(name), read(name, previous), name);
  }
});

test('Shield asks for verified Cargo outputs and denies unverified paths with Baseline',
  {skip: !process.env.SHIELD_BINARY || process.platform === 'win32'}, async t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'rust-verified-output-')));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    const project = join(root, 'project space');
    const pkg = join(project, 'packages', 'acme');
    const outside = join(root, 'outside');
    const binary = (folder, relative, mode = 0o755) => {
      const file = join(folder, relative);
      mkdirSync(dirname(file), {recursive: true});
      writeFileSync(file, '#!/bin/sh\n', {mode});
      return file;
    };
    const debug = binary(pkg, 'target/debug/acme');
    binary(pkg, 'target/release/acme');
    binary(pkg, 'target/debug/noexec', 0o644);
    binary(pkg, 'target/debug/deps/acme-hash');
    binary(pkg, 'target/custom/acme');
    binary(pkg, 'target/aarch64-apple-darwin/debug/acme');
    writeFileSync(join(pkg, 'Cargo.toml'), '[package]\nname = "acme"\n');
    const external = binary(outside, 'target/debug/acme');
    writeFileSync(join(outside, 'Cargo.toml'), '[package]\nname = "outside"\n');
    const hidden = binary(project, '.hidden/target/debug/acme');
    writeFileSync(join(project, '.hidden/Cargo.toml'), '');
    binary(project, 'no-marker/target/debug/acme');
    binary(project, 'outside-marker/target/debug/acme');
    symlinkSync(join(outside, 'Cargo.toml'), join(project, 'outside-marker/Cargo.toml'));
    mkdirSync(join(project, 'linked'));
    symlinkSync(join(outside, 'target'), join(project, 'linked/target'));
    mkdirSync(join(project, 'alias'));
    symlinkSync(join(pkg, 'target'), join(project, 'alias/target'));

    const rows = [
      ['debug', 'packages/acme/target/debug/acme', 'ask'],
      ['release', './packages/acme/target/release/acme', 'ask'],
      ['absolute', debug, 'ask'],
      ['inside-symlink', 'alias/target/debug/acme', 'ask'],
      ['absolute-outside', external, 'deny'],
      ['symlink-outside', 'linked/target/debug/acme', 'deny'],
      ['marker-outside', 'outside-marker/target/debug/acme', 'deny'],
      ['missing-marker', 'no-marker/target/debug/acme', 'deny'],
      ['missing-binary', 'packages/acme/target/release/missing', 'deny'],
      ['nonexecutable', 'packages/acme/target/debug/noexec', 'deny'],
      ['hidden-absolute', hidden, 'deny'],
      ['hidden-relative', '.hidden/target/debug/acme', 'deny'],
      ['parent-segment', 'packages/acme/../acme/target/debug/acme', 'deny'],
      ['deps-output', 'packages/acme/target/debug/deps/acme-hash', 'deny'],
      ['custom-profile', 'packages/acme/target/custom/acme', 'deny'],
      ['target-triple', 'packages/acme/target/aarch64-apple-darwin/debug/acme', 'deny'],
      ['bare-name', 'acme', 'deny'],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => rows.map(([name, executable, expected]) => ({
      name: `${name}-${profile}`, profile, expected,
      input: {kind: 'argv', executable, arguments: ['--version'], original_input: {}},
    })));
    const fixture = join(root, 'cases.json');
    writeFileSync(fixture, JSON.stringify({schema_version: 1, cases}));
    const baseline = path('../../../packs/canonic/baseline/0.21.9/pack.yml', import.meta.url);
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
      '--cases', fixture, '--with-pack', baseline], {cwd: project, encoding: 'utf8', timeout: 30_000});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, `${result.stderr}${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}`);
    assert.equal(report.cases.length, cases.length);
  });
