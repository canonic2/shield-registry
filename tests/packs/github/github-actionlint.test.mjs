// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { actionlintRules, destination, githubActionlintInventory, githubActionlintPack, guide, jobLogRule, previous, version } from '../../../src/packs/github/build-actionlint.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubActionlintCases } from '../../../src/packs/github/actionlint-cases.mjs';
import { githubJobLogCases } from '../../../src/packs/github/job-logs-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = name => fileURLToPath(new URL(name, destination));
const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.21.8/pack.yml', import.meta.url));

function assertDecisions(cases, cwd, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
    '--pack', path('pack.yml'), '--cases', cases, ...extra],
  { cwd, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  assert.equal(report.cases.length, JSON.parse(readFileSync(cases)).cases.length);
}

test('GitHub actionlint candidate reproduces, adds only actionlint and retains previous artifacts', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubActionlintPack());
  const old = json('pack.yml', previous);
  const added = actionlintRules();
  const ghExecutable = old.rules.find(rule => rule.id === 'repository-rest-read-0').conditions.executable;
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.deepEqual(pack.rules.slice(old.rules.length), [...added, jobLogRule(ghExecutable)]);
  assert.deepEqual({ ...pack, version: old.version, description: old.description, rules: old.rules }, old);
  const retained = await caseFileNames(previous);
  const fresh = ['cases-4.json', 'cases-5.json'];
  assert.deepEqual(await caseFileNames(destination), [...retained, ...fresh]);
  for (const name of [...retained, 'LICENSE']) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json('cases-4.json'), githubActionlintCases());
  assert.deepEqual(json('cases-5.json'), githubJobLogCases());
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await githubActionlintInventory());
  assert.deepEqual(inventory.commands.at(-1), { name: 'actionlint', rule_ids: added.map(rule => rule.id) });
  assert.ok(inventory.commands.find(command => command.name === 'gh').rule_ids.includes('repository-job-log'));
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', ...retained, ...fresh])
    assert.equal(validate(json(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
  assert.ok(manifest.commands['canonic/github'].includes('actionlint'));
});

test('Production Shield admits GitHub 0.11.9 and checks every fixture, alone and with Baseline',
  { skip: !process.env.SHIELD_BINARY }, async () => {
    for (const name of await caseFileNames(destination)) assertDecisions(path(name));
    // Baseline's fallback denial yields to the pack's own rules.
    assertDecisions(path('cases-4.json'), undefined, ['--with-pack', baseline]);
  });

test('actionlint checks workflow and configuration paths against approved folders',
  { skip: !process.env.SHIELD_BINARY }, t => {
    const outside = mkdtempSync(join(tmpdir(), 'github-actionlint-outside-'));
    const project = mkdtempSync(join(tmpdir(), 'github-actionlint-project-'));
    t.after(() => {
      rmSync(project, { recursive: true, force: true });
      rmSync(outside, { recursive: true, force: true });
    });
    const workflows = join(project, '.github', 'workflows');
    mkdirSync(workflows, { recursive: true });
    writeFileSync(join(workflows, 'ci.yml'), 'on: push\njobs: {}\n');
    writeFileSync(join(project, '.github', 'actionlint.yaml'), 'self-hosted-runner:\n  labels: []\n');
    mkdirSync(join(project, '.git'));
    writeFileSync(join(project, '.git', 'config'), '[core]\n');
    writeFileSync(join(outside, 'ci.yml'), 'on: push\njobs: {}\n');
    symlinkSync(join(outside, 'ci.yml'), join(workflows, 'linked.yml'));

    const lint = ['allow', 'allow', 'ask'];
    const ask = ['ask', 'ask', 'ask'];
    const requests = [
      ['workflow-file', ['.github/workflows/ci.yml'], lint],
      ['workflow-folder', ['.github/workflows'], lint],
      ['absolute-inside', [join(workflows, 'ci.yml')], lint],
      ['config-file', ['-config-file', '.github/actionlint.yaml', '.github/workflows/ci.yml'], lint],
      ['outside-absolute', [join(outside, 'ci.yml')], ask],
      ['symlink-outside', ['.github/workflows/linked.yml'], ask],
      ['parent-folder', ['../ci.yml'], ask],
      ['protected-state', ['.git/config'], ask],
      ['config-outside', ['-config-file', join(outside, 'ci.yml')], ask],
      ['config-protected', ['-config-file', '.git/config'], ask],
      ['config-attached-inside', ['-config-file=.github/actionlint.yaml'], ask],
      // The value after a bare -format is checked as a path too.
      ['format-separate-outside', ['-format', join(outside, 'ci.yml')], ask],
    ];
    const cases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
      requests.map(([name, args, decisions]) => ({ name: `${name}-${profile}`, profile, expected: decisions[index],
        input: { kind: 'argv', executable: 'actionlint', arguments: args, original_input: {} } })));
    const file = join(outside, 'cases.json');
    writeFileSync(file, JSON.stringify({ schema_version: 1, cases }));
    assertDecisions(file, project, ['--with-pack', baseline]);
  });
