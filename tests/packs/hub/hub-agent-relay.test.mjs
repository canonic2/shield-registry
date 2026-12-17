// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, hubAgentRelayCases, hubAgentRelayPack, previous } from '../../../src/packs/hub/build-agent-relay.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Hub relay pack reproduces and keeps prior fixtures and command inventory', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await hubAgentRelayPack());
  const prior = await caseFileNames(previous);
  const fixtures = await caseFileNames(destination);
  const newFixture = `cases-${prior.length + 1}.json`;
  assert.deepEqual(fixtures, [...prior, newFixture]);
  for (const name of ['commands.json', ...prior]) {
    assert.deepEqual(read(name), read(name, previous), name);
  }
  assert.deepEqual(JSON.parse(read(newFixture)), hubAgentRelayCases());

  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...fixtures]) {
    assert.equal(validate(JSON.parse(read(name))), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.ok(manifest.packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield allows the exact relay tool and preserves neighboring MCP decisions',
  { skip: !process.env.SHIELD_BINARY }, async () => {
  const pack = fileURLToPath(new URL('pack.yml', destination));
  for (const name of await caseFileNames(destination)) {
    const cases = fileURLToPath(new URL(name, destination));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
      { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.cases.length, JSON.parse(read(name)).cases.length);
  }
});
