// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, downloadCasesFile, githubRunDownloadPack, previous } from '../../../src/packs/github/build-run-download.mjs';
import { githubRunDownloadCases } from '../../../src/packs/github/run-download-cases.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const read = (name, root = destination) => readFileSync(path(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));

test('GitHub run download reproduces the release and retains existing fixtures', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubRunDownloadPack());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, downloadCasesFile]);
  for (const name of [...retained, 'LICENSE']) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(downloadCasesFile), githubRunDownloadCases());
  const validate = schemaValidator(schema);
  for (const name of ['pack.yml', downloadCasesFile]) {
    assert.equal(validate(json(name)), true, `${name}: ${JSON.stringify(validate.errors)}`);
  }
  assert.ok(json('../../../release.json', import.meta.url).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('GitHub run download preserves inherited Shield decisions', { skip: !process.env.SHIELD_BINARY }, async () => {
  for (const name of await caseFileNames(destination)) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
      '--cases', path(name)], { encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
    assert.equal(report.cases.length, json(name).cases.length);
  }
});

test('Shield reviews a bounded artifact extraction and explains refusals', { skip: !process.env.SHIELD_BINARY }, t => {
  const project = mkdtempSync(join(tmpdir(), 'shield-github-artifact-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  const folder = join(project, 'evidence');
  for (const dir of [folder, join(project, '.git')]) mkdirSync(dir);
  const cases = join(project, 'cases.json');
  writeFileSync(cases, JSON.stringify(githubRunDownloadCases(folder)));

  for (const companion of [[], ['--with-pack', path('../../../packs/canonic/baseline/0.21.9/pack.yml', import.meta.url)]]) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
      '--cases', cases, '--details', ...companion], { cwd: project, encoding: 'utf8', timeout: 120000, maxBuffer: 32 * 1024 * 1024 });
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    const byName = new Map(report.cases.map(row => [row.name, row]));
    for (const profile of ['loose', 'recommended', 'strict']) {
      const row = byName.get(`run-download-approved-${profile}`);
      assert.ok(row.evaluation.matches.some(match => match.applied && match.rule_id === 'run-download' && match.branch === 'met'));
    }
    for (const [label, rule] of [['no-repository', 'cli-run-download-repo'], ['unlisted-repository', 'cli-repository'],
      ['no-run', 'cli-run-download-run'], ['no-name', 'cli-run-download-name'], ['no-directory', 'cli-run-download-dir'],
      ['multiple-names', 'cli-run-download-single-artifact'], ['protected', 'run-download'], ['outside', 'run-download']]) {
      const row = byName.get(`run-download-${label}-recommended`);
      assert.ok(row.evaluation.guidance.some(item => item.rule_ref.rule_id === rule), label);
    }
  }
});
