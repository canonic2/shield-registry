// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, githubRepositoryGuidancePack, previous } from '../../../src/packs/github/build-repository-guidance.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub repository guidance changes only the diagnostic message', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await githubRepositoryGuidancePack());
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const old = JSON.parse(read('pack.yml', previous));
  const restored = structuredClone(pack);
  const gate = document => document.preconditions.find(item => item.id === 'cli-repository');
  assert.notEqual(gate(pack).on_unmet.message, gate(old).on_unmet.message);
  gate(restored).on_unmet.message = gate(old).on_unmet.message;
  assert.deepEqual({...restored, version: old.version}, old);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), fixtures);
  for (const name of ['LICENSE', 'commands.json', ...fixtures]) assert.deepEqual(read(name), read(name, previous), name);
  assert.ok(JSON.parse(read('../../../release.json', import.meta.url)).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield explains both unlisted repositories and case mismatches without changing decisions',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-github-repository-guidance-'));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    const rows = [
      ['unlisted', ['--repo', 'example-org/dependency'], ['example-org/project'], 'deny'],
      ['different-case', ['-R', 'Example-Org/Project'], ['example-org/project'], 'deny'],
      ['listed', ['--repo', 'example-org/project'], ['example-org/project'], 'allow'],
      ['reviewed-addition', ['--repo=example-org/dependency'], ['example-org/project', 'example-org/dependency'], 'allow'],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap(profile => rows.map(([name, args, repository, expected]) => ({
      name: `${name}-${profile}`, profile, argv: ['gh', 'issue', 'view', '123', ...args], variables: {repository}, expected,
    })));
    const fixture = join(project, 'cases.json');
    writeFileSync(fixture, JSON.stringify({schema_version: 1, cases}));
    for (const root of [previous, destination]) {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml', root),
        '--cases', fixture, '--details'], {cwd: project, encoding: 'utf8', timeout: 30_000});
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stdout + result.stderr);
      const report = JSON.parse(result.stdout);
      assert.equal(report.cases.length, cases.length);
      if (root === previous) continue;
      const denied = report.cases.filter(row => row.expected === 'deny');
      assert.equal(denied.length, cases.filter(row => row.expected === 'deny').length);
      for (const row of denied) {
        const guidance = row.evaluation.guidance.find(item => item.rule_ref.rule_id === 'cli-repository');
        assert.match(guidance?.message ?? '', /^-R or --repo must name a repository listed/);
        assert.match(guidance.message, /exact OWNER\/REPO spelling, including letter case/);
        assert.match(guidance.message, /missing, add it through a reviewed change to the repository setting/);
      }
    }
  });
