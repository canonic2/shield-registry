// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {destination, programTargetPack} from '../../../src/packs/testrun/build-program-targets.mjs';
import {programCases} from '../../../src/packs/testrun/program-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';

test('Testrun program policy is generated and covers independent consent boundaries', async () => {
  const {pack, inventory} = await programTargetPack();
  const packFile = new URL('pack.yml', destination);
  const casesFile = new URL((await caseFileNames(destination)).at(-1), destination);
  assert.deepEqual(JSON.parse(readFileSync(packFile)), pack);
  assert.deepEqual(JSON.parse(readFileSync(new URL('commands.json', destination))), inventory);
  assert.deepEqual(JSON.parse(readFileSync(casesFile)), programCases);
  const validate = schemaValidator(schema);
  for (const doc of [pack, programCases]) {
    assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  }
});

// Local releases supply Shield. CI runs the schema validation above.
test('production Shield passes every Testrun program case',
  {skip: !process.env.SHIELD_BINARY}, async () => {
  const packFile = new URL('pack.yml', destination);
  const casesFile = new URL((await caseFileNames(destination)).at(-1), destination);
  const result = spawnSync(process.env.SHIELD_BINARY,
    ['__internal', 'test-pack', '--pack', packFile.pathname, '--cases', casesFile.pathname],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(JSON.parse(result.stdout).passed, true);
});
