// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, hubAgentAllowCases, hubAgentAllowPack, previous } from '../../../src/packs/hub/build-agent-allow.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => JSON.parse(readFileSync(new URL(name, root)));

test('Hub agent permissions reproduce and preserve the reviewed fixture inputs', async () => {
  const pack = read('pack.yml');
  assert.deepEqual(pack, hubAgentAllowPack());
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), fixtures);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtures]) {
    assert.equal(validate(read(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  for (const name of fixtures) assert.deepEqual(read(name), await hubAgentAllowCases(name));
  const manifest = read('../../../release.json', import.meta.url);
  assert.ok(manifest.packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield allows sub-agent operations and preserves other Hub decisions', { skip: !process.env.SHIELD_BINARY }, async () => {
  const pack = fileURLToPath(new URL('pack.yml', destination));
  for (const name of await caseFileNames(destination)) {
    const fixtures = fileURLToPath(new URL(name, destination));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', fixtures],
      { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, read(name).cases.length);
  }
});
