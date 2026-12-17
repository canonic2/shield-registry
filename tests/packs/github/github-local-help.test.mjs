// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, githubLocalHelpArtifacts, githubLocalHelpGuide, version } from '../../../src/packs/github/build-local-help.mjs';
import { githubPack0116 } from '../../../src/packs/github/build-graphql-pack.mjs';
import { githubRepositoryCaseCases } from '../../../src/packs/github/repository-case-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root), 'utf8');
const artifacts = githubLocalHelpArtifacts();

test('GitHub local help artifacts reproduce and preserve the previous rules', async () => {
  const validate = schemaValidator(schema);
  for (const [name, document] of artifacts) {
    assert.deepEqual(JSON.parse(read(name)), document, name);
    if (name !== 'commands.json') assert.ok(validate(document), JSON.stringify(validate.errors));
  }
  const previous = githubPack0116();
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack.rules.slice(0, previous.rules.length).map(({ agents, ...rule }) => rule), previous.rules);
  assert.equal(read('README.md'), await githubLocalHelpGuide());
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

test('Codex host prefixes cover only GitHub tracker reads', () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.ok(pack.capabilities.includes('agent-outputs-v1'));
  assert.deepEqual(Object.fromEntries(pack.rules.filter(rule => rule.agents)
    .map(rule => [rule.id, rule.agents.codex.prefixes])), {
    'issue-pr-list': [['gh', ['issue', 'pr'], 'list']],
    'issue-pr-view': [['gh', ['issue', 'pr'], 'view']],
    'read-options': [['gh', 'label', 'list']],
  });
});

test('GitHub repository option denials explain case-sensitive matching',
  { skip: !process.env.SHIELD_BINARY }, t => {
    const project = mkdtempSync(join(tmpdir(), 'shield-github-repository-case-'));
    t.after(() => rmSync(project, { recursive: true, force: true }));
    const path = join(project, 'cases.json');
    const cases = githubRepositoryCaseCases().filter(row => row.profile === 'recommended' &&
      /-(short|long|attached)-mixed-/.test(row.name));
    writeFileSync(path, JSON.stringify({ schema_version: 1, cases }));
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
      '--pack', fileURLToPath(new URL('pack.yml', destination)), '--cases', path, '--details'],
    { cwd: project, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const report = JSON.parse(result.stdout);
    assert.equal(report.cases.length, cases.length);
    for (const row of report.cases) {
      assert.ok(row.evaluation.guidance.some(item => item.rule_ref.rule_id === 'cli-repository' &&
        /case-sensitively.*exact OWNER\/REPO spelling/.test(item.message)), row.name);
    }
  });

for (const baseline of [false, true]) {
  test(`GitHub local help and previous policy cases${baseline ? ' with Baseline' : ''}`,
    { skip: !process.env.SHIELD_BINARY }, t => {
      const cases = artifacts.filter(([name]) => name.startsWith('cases'));
      const companion = new URL('../../../packs/canonic/baseline/0.21.7/pack.yml', import.meta.url);
      for (const [name, document] of cases) {
        const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
          '--pack', fileURLToPath(new URL('pack.yml', destination)),
          '--cases', fileURLToPath(new URL(name, destination)),
          ...(baseline ? ['--with-pack', fileURLToPath(companion)] : [])],
        { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
        assert.ifError(result.error);
        const report = JSON.parse(result.stdout || '{}');
        assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
        assert.equal(report.cases.length, document.cases.length);
      }
      t.diagnostic(`Verified ${cases.reduce((count, [, document]) => count + document.cases.length, 0)} decisions.`);
    });
}
