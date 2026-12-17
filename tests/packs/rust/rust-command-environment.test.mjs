// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, guide, rustCommandEnvironmentCases, rustCommandEnvironmentPack } from '../../../src/packs/rust/build-command-environment.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';
import { rustEnvironmentPreview } from '../../../src/packs/rust/environment-preview.mjs';

const path = name => fileURLToPath(new URL(name, destination));

test('Rust command environment artifacts reproduce and satisfy the source schema', async () => {
  const validate = schemaValidator(schema);
  for (const [name, source] of [
    ['pack.yml', await rustCommandEnvironmentPack()],
    ['cases-2.json', rustCommandEnvironmentCases()],
  ]) {
    assert.deepEqual(JSON.parse(readFileSync(path(name))), source);
    assert.ok(validate(source), JSON.stringify(validate.errors));
  }
  assert.equal(readFileSync(path('README.md'), 'utf8'), guide);
});

test('Rust command environment preserves argv decisions and checks shell assignments', { skip: !process.env.SHIELD_BINARY }, t => {
  const root = mkdtempSync(join(tmpdir(), 'rust-command-environment-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const combined = rustEnvironmentPreview(root, true);
  const baseline = version => fileURLToPath(new URL(`../../../packs/canonic/baseline/${version}/pack.yml`, import.meta.url));
  for (const [cases, extra] of [
    [path('cases.json'), []],
    [rustEnvironmentPreview(root), []],
    ...['0.21.3', '0.21.7'].map(version => [combined, ['--with-pack', baseline(version)]]),
  ]) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', path('pack.yml'), '--cases', cases, ...extra],
    { encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, JSON.parse(readFileSync(cases)).cases.length);
  }
});
