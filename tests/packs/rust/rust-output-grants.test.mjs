import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, caseFiles, exampleGrant, guidance, guide, previous, rustOutputGrantsPack, version}
  from '../../../src/packs/rust/build-output-grants.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {format2Pack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Rust output grants changes only the build output guidance of 0.2.14', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await rustOutputGrantsPack());
  // Compared in format 2: each 0.2.14 rule with its Recommended decision.
  const old = format2Pack(json('pack.yml', previous));
  const restored = structuredClone(pack);
  const rule = restored.rules.find(row => row.id === 'project-build-output');
  assert.deepEqual(rule.guidance, guidance);
  assert.equal(rule.decision, 'ask');
  delete rule.guidance;
  assert.deepEqual({...restored, version: old.version}, old);
  // Shield limits the message by bytes, the schema by characters.
  assert.ok(Buffer.byteLength(guidance.message) <= 512);
  // The fixtures are the Recommended cases of 0.2.14, in order.
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(candidate), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const recommended = (await caseDocuments(previous)).flatMap(document => document.cases)
    .filter(row => row.profile === 'recommended')
    .map(({profile, variables, ...row}) => ({...row, ...(variables ? {settings: variables} : {})}));
  assert.deepEqual(files.flatMap(([, document]) => document.cases), recommended);
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  assert.equal(read('README.md').toString(), guide(pack));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/rust/${version}/pack.yml`).length, 1);
});

function run(args, options = {}) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', ...args],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024, ...options});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report.cases;
}

function project(t) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'rust-output-grants-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  return root;
}

test('Shield retains earlier Rust decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(candidate))
    assert.equal(run(['--pack', path('pack.yml'), '--cases', path(name)]).length, json(name).cases.length);
});

test('Shield asks for a verified build output and reports the grant route',
  {skip: !process.env.SHIELD_BINARY || process.platform === 'win32'}, t => {
    const root = project(t);
    mkdirSync(join(root, 'target/debug'), {recursive: true});
    writeFileSync(join(root, 'Cargo.toml'), '');
    const executable = join(root, 'target/debug/acme');
    writeFileSync(executable, '#!/bin/sh\n', {mode: 0o755});
    const cases = join(root, 'cases.json');
    writeFileSync(cases, JSON.stringify({schema_version: 2, cases: [{
      name: 'verified-output', expected: 'ask',
      input: {kind: 'argv', executable, arguments: ['--json', 'manager', 'stop'], original_input: {}},
    }]}));
    const rows = run(['--details', '--pack', path('pack.yml'), '--cases', cases], {cwd: root});
    assert.equal(rows.length, 1);
    for (const row of rows) {
      const evaluation = row.evaluation.explanation ?? row.evaluation;
      assert.ok(evaluation.guidance?.some(item => item.message === guidance.message), JSON.stringify(row));
    }
  });

test('The example grant allows only its exact commands, binary and data root', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = project(t);
  // A grant's rules are custom rules, which outrank packs. Evaluate them alone.
  const pack = join(root, 'grant.json');
  writeFileSync(pack, JSON.stringify({
    schema_version: 2, kind: 'pack', id: 'acme/grant', version: '1.0.0', description: 'Example grant',
    license: 'MIT', maintainers: ['Acme'], engines: {shield: '*'},
    capabilities: ['argument-rules-v1', 'command-environment-v1', 'location-v1', 'requirements-v1', 'structured-rules-v1'],
    rules: exampleGrant.changes.map(change => change.rule),
  }));
  const set = 'TESTRUN_DATA_ROOT=/tmp/acme-qa RUST_MIN_STACK=16777216';
  const binary = '/workspace/acme/packages/testrun/target/debug/testrun';
  const suite = '--json suite run --root /tmp/acme-project --report-dir /tmp/acme-report';
  const rows = [
    // The three reported commands.
    ['suite', `env ${set} ${binary} ${suite}`, 'allow'],
    ['disconnect', `env ${set} ${binary} --json disconnect --target device:ACME`, 'allow'],
    ['manager-stop', `env ${set} ${binary} --json manager stop`, 'allow'],
    ['without-env', `${set} ${binary} --json manager stop`, 'allow'],
    ['other-target', `env ${set} ${binary} --json disconnect --target device:OTHER`, 'ask'],
    ['other-report', `env ${set} ${binary} --json suite run --root /tmp/acme-project --report-dir /tmp/other`, 'ask'],
    ['other-operation', `env ${set} ${binary} --json snapshot accept`, 'ask'],
    ['extra-argument', `env ${set} ${binary} --json manager stop --force`, 'ask'],
    ['other-data-root', `env TESTRUN_DATA_ROOT=/tmp/other ${binary} --json manager stop`, 'ask'],
    ['other-variable', `env ${set} ACME_MODE=1 ${binary} --json manager stop`, 'ask'],
    ['other-build', `env ${set} /workspace/acme/packages/testrun/target/release/testrun --json manager stop`, 'ask'],
    ['other-binary', `env ${set} /workspace/acme/packages/gate/target/debug/gate --json manager stop`, 'ask'],
  ];
  const cases = join(root, 'cases.json');
  writeFileSync(cases, JSON.stringify({schema_version: 2, cases: rows.map(([name, source, expected]) => ({
    name, expected,
    input: {kind: 'shell', source, dialect: 'bash', original_input: {command: source}},
  }))}));
  assert.equal(run(['--pack', pack, '--cases', cases], {cwd: root}).length, rows.length);
});
