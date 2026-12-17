// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, guide, previous, retained, uuidgenRelease} from '../../../src/packs/baseline/build-uuidgen.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const fixture = 'cases-9.json';

test('Baseline uuidgen candidate is reproducible and preserves existing decision fixtures', async () => {
  const validate = schemaValidator(schema);
  for (const [name, document] of Object.entries(await uuidgenRelease())) {
    assert.deepEqual(JSON.parse(read(name)), document, name);
    if (name !== 'commands.json') assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  assert.equal(read('README.md').toString(), guide);
});

test('Production Shield verifies Baseline decisions and classifies uuidgen',
  {skip: !process.env.SHIELD_BINARY}, () => {
    const pack = fileURLToPath(new URL('pack.yml', destination));
    for (const name of [...retained.filter(name => name.startsWith('cases')), fixture]) {
      const cases = fileURLToPath(new URL(name, destination));
      const response = spawnSync(process.env.SHIELD_BINARY,
        ['__internal', 'test-pack', '--pack', pack, '--cases', cases, ...(name === fixture ? ['--details'] : [])],
        {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(response.error);
      const report = JSON.parse(response.stdout || '{}');
      assert.equal(response.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + response.stderr);
      assert.equal(report.passed, true, name);
      assert.equal(report.cases.length, JSON.parse(read(name)).cases.length, name);
      if (name !== fixture) continue;
      for (const result of report.cases) {
        const applied = result.evaluation.matches.filter(match => match.applied).map(match => match.rule_id);
        const expected = result.expected === 'deny' ? 'unclassified-argv'
          : result.name.startsWith('uuidgen-header-') ? 'uuidgen-header' : 'uuidgen';
        assert.deepEqual(applied, [expected], result.name);
      }
    }
  });
