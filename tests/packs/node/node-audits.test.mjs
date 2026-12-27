import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {auditCases} from '../../../src/packs/node/audit-rules.mjs';
import {projectTestCases} from '../../../src/packs/node/project-test-default-cases.mjs';
import {addedRules, auditPack, caseFiles, commandIndex, directory, guide, previous} from '../../../src/packs/node/build-audits.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('the candidate changes only project test defaults and adds the audit rules', async () => {
  const pack = await auditPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  const old = json('pack.yml', previous);
  assert.equal(pack.settings.project_node_tests.default, 'enabled');
  assert.deepEqual(pack.settings.project_node_tests.values, ['enabled', 'ask']);
  old.settings.project_node_tests = pack.settings.project_node_tests;
  for (const rule of old.rules.filter(rule => ['node-host-project-tests', 'node-codex-test-prefix'].includes(rule.id)))
    (rule.when ??= []).push({setting: 'project_node_tests', equals: 'enabled'});
  const unchanged = rule => !['node-test', 'node-trusted-project-tests'].includes(rule.id);
  assert.deepEqual(pack.rules.slice(0, old.rules.length).filter(unchanged), old.rules.filter(unchanged));
  const trusted = pack.rules.find(rule => rule.id === 'node-trusted-project-tests');
  assert.deepEqual(trusted.conditions.environment, {unset_or_empty: ['NODE_OPTIONS']});
  assert.equal(trusted.requirements.argument_paths.operands.kind, 'file');
  assert.deepEqual(pack.rules.slice(old.rules.length).map(({id}) => id), addedRules);
  assert.deepEqual({...pack, version: null, rules: null}, {...old, version: null, rules: null});
  // Shield refuses a larger pack.
  assert.ok(statSync(new URL('pack.yml', directory)).size < 1024 * 1024);
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('audits and project tests are decided the same way with Baseline installed', {skip}, () => {
  const root = new URL('../../../', import.meta.url);
  const folder = mkdtempSync(join(tmpdir(), 'node-audits-'));
  try {
    const file = join(folder, 'cases.json');
    const cases = [...auditCases.cases, ...projectTestCases.cases];
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file],
      {cwd: fileURLToPath(root), withPacks: [fileURLToPath(new URL('packs/canonic/baseline/0.21.29/pack.yml', root))]});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
