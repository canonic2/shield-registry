// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, guide, interfaceAddressRelease, previous} from '../../../src/packs/baseline/build-interface-address.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselinePreviewCasesPath} from '../../../src/packs/baseline/preview.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const packPath = fileURLToPath(new URL('pack.yml', destination));

function assertDecisions(args, count, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', ...args], {
    cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024,
  });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.passed, true);
  assert.equal(report.cases.length, count);
}

test('Baseline interface address candidate adds one rule and retains earlier rules and fixtures', async () => {
  for (const [name, document] of Object.entries(await interfaceAddressRelease())) assert.deepEqual(json(name), document);
  const pack = json('pack.yml');
  const prior = json('pack.yml', previous);
  assert.equal(pack.rules.pop().id, 'ipconfig-interface-address');
  assert.deepEqual(pack, {...prior, version: '0.21.2'});
  assert.equal(read('README.md').toString(), guide);
  for (const name of ['cases.json', 'LICENSE']) assert.deepEqual(read(name), read(name, previous));
  const priorCases = json('cases-2.json', previous).cases;
  assert.deepEqual(json('cases-2.json').cases.slice(0, priorCases.length), priorCases);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', 'cases.json', 'cases-2.json']) assert.equal(validate(json(name)), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/baseline/0.21.2/pack.yml').length, 1);
});

test('Production Shield evaluates both Baseline interface address fixture files',
  {skip: !process.env.SHIELD_BINARY}, t => {
    for (const name of ['cases.json', 'cases-2.json']) {
      const path = baselinePreviewCasesPath(t, new URL(name, destination));
      assertDecisions(['--pack', packPath, '--cases', path], json(name).cases.length);
    }
  });
