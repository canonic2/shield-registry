// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, destination, githubRunDownloadAllPack, previous, retainedCases, version } from '../../../src/packs/github/build-run-download-all.mjs';
import { githubRunDownloadAllCases } from '../../../src/packs/github/run-download-all-cases.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const baseline = path('../../../packs/canonic/baseline/0.21.11/pack.yml', import.meta.url);

test('GitHub run artifact policy reproduces the pending source and retains existing coverage', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await githubRunDownloadAllPack());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, casesFile]);
  for (const name of retained) assert.equal(read(name).toString(), (await retainedCases(name)).toString(), name);
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const cases = JSON.parse(read(casesFile));
  assert.deepEqual(cases, githubRunDownloadAllCases());
  const validate = schemaValidator(schema);
  for (const document of [pack, cases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.ok(manifest.packs.includes(`packs/${pack.id}/${version}/pack.yml`));
  assert.equal(pack.rules.find(rule => rule.id === 'run-download').agents, undefined);
});

function evaluate(cases, cwd, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
    '--cases', cases, ...extra], { cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 32 * 1024 * 1024 });
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  return report;
}

test('Shield reviews workflow archive extraction and retains existing GitHub decisions',
  { skip: !process.env.SHIELD_BINARY }, async t => {
    const root = mkdtempSync(join(tmpdir(), 'shield-github-run-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const project = join(root, 'project');
    for (const folder of ['evidence', '.git']) mkdirSync(join(project, folder), { recursive: true });
    symlinkSync(root, join(project, 'outside'), 'dir');
    for (const name of await caseFileNames(destination)) evaluate(path(name), project);
    const reviewed = evaluate(path(casesFile), project, ['--with-pack', baseline, '--details']);
    for (const row of reviewed.cases.filter(row => row.expected === 'ask')) {
      const matches = (row.evaluation.explanation ?? row.evaluation).matches;
      assert.ok(matches.some(match => match.applied && match.rule_id === 'run-download' && match.branch === 'met'), row.name);
    }

    const shellCases = join(root, 'cwd-cases.json');
    writeFileSync(shellCases, JSON.stringify(githubRunDownloadAllCases({ checkWorkingFolder: true })));
    evaluate(shellCases, project, ['--with-pack', baseline]);
  });
