// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { credentialEnvironmentPack, releases } from '../../../src/packs/shared/build-credential-environment-packs.mjs';
import { packDirectory } from '../../../src/packs/shared/build-selector-compaction.mjs';
import { credentialEnvironmentCases } from '../../../src/packs/shared/credential-environment-cases.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

for (const [name, { previous, version }] of Object.entries(releases)) {
  const source = packDirectory(name, previous);
  const destination = packDirectory(name, version);

  test(`${name} retains its predecessor's rules and adds schema-valid environment declarations`, async () => {
    const previousPack = JSON.parse(await readFile(new URL('pack.yml', source)));
    const pack = JSON.parse(await readFile(new URL('pack.yml', destination)));
    assert.deepEqual(pack, await credentialEnvironmentPack(name));
    assert.deepEqual(pack.rules, previousPack.rules);
    const validate = schemaValidator(schema);
    assert.equal(validate(pack), true, JSON.stringify(validate.errors));
    const oldFixtures = await caseFileNames(source);
    for (const file of ['LICENSE', 'commands.json', ...oldFixtures]) {
      assert.deepEqual(await readFile(new URL(file, destination)), await readFile(new URL(file, source)), file);
    }
    const cases = JSON.parse(await readFile(new URL(`cases-${oldFixtures.length + 1}.json`, destination)));
    assert.deepEqual(cases, credentialEnvironmentCases[name]);
    assert.equal(validate(cases), true, JSON.stringify(validate.errors));
  });

  test(`${name} reviews credential and configuration assignments under Shield 0.73`,
    {skip: !process.env.SHIELD_BINARY}, async () => {
      const manifest = fileURLToPath(new URL('pack.yml', destination));
      for (const file of await caseFileNames(destination)) {
        const cases = fileURLToPath(new URL(file, destination));
        const result = spawnSync(process.env.SHIELD_BINARY,
          ['__internal', 'test-pack', '--pack', manifest, '--cases', cases],
          {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
        assert.ifError(result.error);
        const report = JSON.parse(result.stdout || '{}');
        assert.equal(result.status, 0, result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
        assert.equal(report.passed, true);
      }
    });
}
