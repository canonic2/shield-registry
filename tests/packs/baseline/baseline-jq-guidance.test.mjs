// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {destination, guide, jqGuidanceRelease, previous, retained} from '../../../src/packs/baseline/build-jq-guidance.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const fixture = 'cases-8.json';

test('Baseline jq guidance candidate is reproducible and preserves existing decision fixtures', async () => {
  const validate = schemaValidator(schema);
  for (const [name, document] of Object.entries(await jqGuidanceRelease())) {
    assert.deepEqual(JSON.parse(read(name)), document, name);
    if (name !== 'commands.json') assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  for (const name of retained) assert.deepEqual(read(name), read(name, previous), name);
  assert.equal(read('README.md').toString(), guide);
});

test('Production Shield verifies Baseline decisions and reports jq and find guidance',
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
      for (const result of report.cases.filter(row => row.expected === 'deny' && row.name.startsWith('jq-'))) {
        assert.ok(result.evaluation.matches.some(match => match.applied && match.rule_id === 'review-jq'), result.name);
        assert.ok(result.evaluation.guidance.some(row => row.message.includes('checked shell redirection')), result.name);
      }
      for (const result of report.cases.filter(row => row.expected === 'deny' && row.name.startsWith('find-'))) {
        const match = result.evaluation.matches.find(match => match.applied && match.rule_id === 'read-find');
        assert.ok(match, result.name);
        assert.ok(result.evaluation.guidance.some(row =>
          row.alternatives?.some(text => text.includes('-newer') && text.includes('-mtime'))), result.name);
        if (/^find-(?:newer|anewer|cnewer|newermm)-/.test(result.name)) {
          assert.ok(match.requirement_checks.some(check =>
            check.predicate_path === '/requirements/targets' && check.code === 'evidence_unavailable'), result.name);
        }
      }
    }
  });
