// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { candidate, casesFile, nodeYarnNodeVersionInventory, nodeYarnNodeVersionPack, previous, version,
  yarnNodeVersionRule } from '../../../src/packs/node/build-yarn-node-version.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeYarnNodeVersionCases } from '../../../src/packs/node/yarn-node-version-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Node yarn node version adds only the plain probe rule and its fixtures', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await nodeYarnNodeVersionPack());
  const old = json('pack.yml', previous);
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, -1)}, old);
  const rule = pack.rules.at(-1);
  assert.equal(rule.id, yarnNodeVersionRule);
  assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'ask'});
  assert.deepEqual(rule.conditions.cwd, {within: {root: 'project'}});
  const inventory = json('commands.json');
  assert.deepEqual(inventory, await nodeYarnNodeVersionInventory());
  assert.ok(inventory.commands.find(command => command.name === 'yarn').rule_ids.includes(yarnNodeVersionRule));
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, added]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(added), nodeYarnNodeVersionCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeYarnNodeVersionCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function evaluate(name, cwd, details = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
    '--cases', nodeEngineCasesPath(path(name)), ...details], {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  assert.equal(report.cases.length, json(name).cases.length);
  return report;
}

test('Shield decides the Yarn node version probe and retains earlier Node decisions', {skip: !process.env.SHIELD_BINARY},
  async t => {
    // An empty project: no Yarn configuration that could change the decision.
    const project = realpathSync(mkdtempSync(join(tmpdir(), 'shield-yarn-node-version-')));
    t.after(() => rmSync(project, {recursive: true, force: true}));
    for (const name of await caseFileNames(candidate)) evaluate(name, new URL('../../..', import.meta.url).pathname);
    const report = evaluate(await casesFile(), project, ['--details']);
    for (const row of report.cases.filter(row => row.expected === 'allow' && row.name.match(/^yarn-node-(version|short-version|yarnpkg|absolute-yarn)-/))) {
      const matches = (row.evaluation.explanation ?? row.evaluation).matches;
      assert.ok(matches.some(match => match.applied && match.rule_id === yarnNodeVersionRule), row.name);
    }
    // The report combined the Node pack with Baseline, whose fallback refused
    // the probe; a regular Node rule outranks another pack's fallback.
    const cases = join(project, 'with-baseline.json');
    writeFileSync(cases, JSON.stringify({schema_version: 1, cases: ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `yarn-node-version-baseline-${profile}`, profile, argv: ['yarn', 'node', '--version'],
      expected: ['allow', 'allow', 'ask'][index]}))}));
    const baseline = path('../../../packs/canonic/baseline/0.21.11/pack.yml', import.meta.url);
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
      '--cases', cases, '--with-pack', baseline], {cwd: project, encoding: 'utf8', timeout: 120_000});
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
  });
