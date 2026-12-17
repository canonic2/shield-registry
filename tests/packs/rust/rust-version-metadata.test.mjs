// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, environmentCasesFile, metadataCasesFile, previous, rustVersionMetadataRelease } from '../../../src/packs/rust/build-version-metadata.mjs';
import { rustCommandEnvironmentCases } from '../../../src/packs/rust/build-command-environment.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { rustVersionMetadataCases } from '../../../src/packs/rust/version-metadata-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('Rust compiler metadata release reproduces and preserves previous rules and cases', async () => {
  const {pack, commands} = await rustVersionMetadataRelease();
  assert.deepEqual(JSON.parse(read('pack.yml')), pack);
  assert.deepEqual(JSON.parse(read('commands.json')), commands);
  const old = JSON.parse(read('pack.yml', previous));
  assert.deepEqual({...pack, version: old.version, engines: old.engines, rules: pack.rules.slice(0, old.rules.length)}, old);
  assert.equal(pack.engines.shield, '>=0.73.0, <1.0.0');
  assert.equal(pack.rules.length - old.rules.length, 8);
  assert.ok(read('pack.yml').length <= 1_048_576);
  const existingCases = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...existingCases, metadataCasesFile]);
  for (const name of ['LICENSE', ...existingCases.filter(name => name !== environmentCasesFile)]) {
    assert.deepEqual(read(name), read(name, previous));
  }
  assert.deepEqual(JSON.parse(read(environmentCasesFile)), rustCommandEnvironmentCases(false, true));
  assert.deepEqual(JSON.parse(read(metadataCasesFile)), rustVersionMetadataCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, rustVersionMetadataCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  assert.ok(JSON.parse(read('../../../release.json', import.meta.url)).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

function check(cases, cwd, companion) {
  const args = ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', cases];
  if (companion) args.push('--with-pack', path(`../../../packs/canonic/baseline/${companion}/pack.yml`, import.meta.url));
  const result = spawnSync(process.env.SHIELD_BINARY, args,
    {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, JSON.parse(readFileSync(cases)).cases.length);
}

test('Shield allows exact version queries and reviews xtask from a writable package',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-rust-version-'));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    const packageDir = join(project, 'package');
    mkdirSync(join(packageDir, 'src'), {recursive: true});
    writeFileSync(join(packageDir, 'Cargo.toml'), '[package]\nname = "example"\nversion = "0.1.0"\n');
    writeFileSync(join(packageDir, 'src/main.rs'), 'fn main() {}\n');
    for (const name of await caseFileNames(previous)) check(path(name));
    for (const companion of [null, '0.21.6', '0.21.9']) check(path(metadataCasesFile), packageDir, companion);

    const cases = ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `existing-compilation-${profile}`, profile, argv: ['rustc', 'src/main.rs'], expected: ['allow', 'allow', 'ask'][index],
    }));
    const file = join(project, 'compile.json');
    writeFileSync(file, JSON.stringify({schema_version: 1, cases}));
    check(file, packageDir);
  });
