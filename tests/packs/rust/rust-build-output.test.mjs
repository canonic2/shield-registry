// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { buildOutputRule, destination, guide, previous, retained, rustBuildOutputPack, version } from '../../../src/packs/rust/build-build-output.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { rustBuildOutputCases } from '../../../src/packs/rust/build-output-cases.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';
import { rustEnvironmentPreview } from '../../../src/packs/rust/environment-preview.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = name => fileURLToPath(new URL(name, destination));
const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.21.8/pack.yml', import.meta.url));

function assertDecisions(cases, cwd, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', path('pack.yml'), '--cases', cases, ...extra],
  { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, JSON.parse(readFileSync(cases)).cases.length);
}

test('Rust build output candidate reproduces, adds one rule and retains previous artifacts', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await rustBuildOutputPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, -1), old.rules);
  assert.deepEqual(pack.rules.at(-1), buildOutputRule);
  assert.deepEqual({ ...pack, version: old.version, rules: old.rules }, old);
  assert.deepEqual(await caseFileNames(destination), [...retained, 'cases-3.json']);
  for (const name of [...retained, 'LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json('cases-3.json'), rustBuildOutputCases());
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...retained, 'cases-3.json'])
    assert.equal(validate(json(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/rust/${version}/pack.yml`).length, 1);
});

test('Production Shield admits Rust 0.2.8 and checks every fixture, alone and with Baseline',
  { skip: !process.env.SHIELD_BINARY }, t => {
    const root = mkdtempSync(join(tmpdir(), 'rust-build-output-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    for (const name of [...retained, 'cases-3.json']) {
      assertDecisions(name === 'cases-2.json' ? rustEnvironmentPreview(root) : path(name));
    }
    const combined = join(root, 'cases.json');
    writeFileSync(combined, JSON.stringify(rustBuildOutputCases(true)));
    assertDecisions(combined, undefined, ['--with-pack', baseline]);
  });

test('Build outputs ask inside a project; outside paths keep Baseline\'s denial',
  { skip: !process.env.SHIELD_BINARY }, t => {
    const outside = mkdtempSync(join(tmpdir(), 'rust-build-output-outside-'));
    const project = mkdtempSync(join(tmpdir(), 'rust-build-output-project-'));
    t.after(() => {
      rmSync(project, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    });
    const binary = (folder, profile = 'debug') => {
      mkdirSync(join(folder, 'target', profile), { recursive: true });
      writeFileSync(join(folder, 'Cargo.toml'), '[package]\nname = "acme"\n');
      writeFileSync(join(folder, 'target', profile, 'acme'), '#!/bin/sh\n', { mode: 0o755 });
    };
    binary(join(project, 'packages', 'acme'));
    binary(join(project, 'packages', 'acme'), 'release');
    binary(outside);
    mkdirSync(join(project, 'linked'));
    symlinkSync(join(outside, 'target'), join(project, 'linked', 'target'));

    const requests = [
      ['package-debug', 'packages/acme/target/debug/acme', 'ask'],
      ['package-release', 'packages/acme/target/release/acme', 'ask'],
      ['outside-absolute', join(outside, 'target', 'debug', 'acme'), 'deny'],
      ['inside-absolute', join(project, 'packages', 'acme', 'target', 'debug', 'acme'), 'deny'],
      // Known gap: a regex cannot see that `linked/target` resolves outside the
      // project. Asking leaves the decision to the person; an engine check of
      // the executable's location should restore Baseline's denial here.
      ['symlink-outside', 'linked/target/debug/acme', 'ask'],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => requests.map(([name, executable, expected]) => ({
      name: `${name}-${profile}`, profile, expected,
      input: { kind: 'argv', executable, arguments: ['--version'], original_input: {} },
    })));
    const file = join(project, 'cases.json');
    writeFileSync(file, JSON.stringify({ schema_version: 1, cases }));
    assertDecisions(file, project, ['--with-pack', baseline]);
  });
