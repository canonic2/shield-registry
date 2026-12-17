// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { candidate, casesFile, maxTasks, nodeTurboPreviewInventory, nodeTurboPreviewPack, previous, reviewedEnvironment,
  ruleIds, version } from '../../../src/packs/node/build-turbo-preview.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeTurboPreviewCases } from '../../../src/packs/node/turbo-preview-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Node Turbo previews add only the preview rules and their fixtures', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await nodeTurboPreviewPack());
  const old = json('pack.yml', previous);
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, old.rules.length)}, old);
  const added = pack.rules.slice(old.rules.length);
  assert.deepEqual(added.map(rule => rule.id), ruleIds);
  assert.equal(added.length, 3 * maxTasks);
  for (const rule of added) {
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'}, rule.id);
    assert.deepEqual(rule.conditions.cwd, {within: {root: 'project'}}, rule.id);
    assert.equal(rule.conditions.arguments.operands, false, rule.id);
    assert.deepEqual(rule.requirements.environment.unset_or_empty, reviewedEnvironment, rule.id);
    assert.equal(rule.on_unmet.decision, 'ask', rule.id);
    assert.ok(rule.on_unmet.message.length <= 512, rule.id);
    assert.equal(rule.agents, undefined, rule.id);
  }
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await nodeTurboPreviewInventory());
  for (const name of ['yarn', 'pnpm'])
    assert.ok(ruleIds.every(id => inventory.commands.find(command => command.name === name).rule_ids.includes(id)), name);
  const casesName = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, casesName]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(casesName), nodeTurboPreviewCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeTurboPreviewCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function evaluate(packRoot, cases, cwd, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml', packRoot),
    '--cases', nodeEngineCasesPath(cases), ...details], {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  return report;
}

test('Shield decides the Turbo previews and retains earlier Node decisions', {skip: !process.env.SHIELD_BINARY},
  async t => {
    // An empty project: no package manager configuration that could change the decision.
    const project = realpathSync(mkdtempSync(join(tmpdir(), 'shield-turbo-preview-')));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    for (const name of await caseFileNames(previous))
      evaluate(candidate, path(name), new URL('../../..', import.meta.url).pathname);
    const report = evaluate(candidate, path(await casesFile()), project, ['--details']);
    assert.equal(report.cases.length, nodeTurboPreviewCases.cases.length);
    for (const row of report.cases.filter(row => row.expected === 'allow' && !row.name.includes('metadata-retained'))) {
      const matches = (row.evaluation.explanation ?? row.evaluation).matches;
      assert.ok(matches.some(match => match.applied && ruleIds.includes(match.rule_id)), row.name);
    }
  });

test('The reported previews were reviewed by the previous release', {skip: !process.env.SHIELD_BINARY}, async t => {
  const project = realpathSync(mkdtempSync(join(tmpdir(), 'shield-turbo-preview-old-')));
  t.after(() => rmSync(project, {recursive: true, force: true}));
  const cases = join(project, 'reported.json');
  writeFileSync(cases, JSON.stringify({schema_version: 1, cases: [
    ['graph', ['yarn', 'turbo', 'run', 'lint', '--filter=@example/app', '--graph']],
    ['dry', ['yarn', 'turbo', 'run', 'lint', 'typecheck', 'format:check', '--filter=@example/app', '--dry=text',
      '--cache=local:r,remote:']],
  ].map(([name, argv]) => ({name, profile: 'recommended', expected: 'ask',
    input: {kind: 'shell', dialect: 'posix', dialect_version: null, source: argv.join(' '), original_input: {}}}))}));
  const report = evaluate(previous, cases, project, ['--details']);
  for (const row of report.cases) {
    const matches = (row.evaluation.explanation ?? row.evaluation).matches;
    assert.ok(matches.some(match => match.applied && match.rule_id === 'ecosystem-manager-tsc-review'), row.name);
  }
});
