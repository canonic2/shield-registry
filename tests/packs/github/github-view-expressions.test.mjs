// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { casesFile, changedRetainedCases, destination, expressionBranches, retainedCaseFiles, expressionOptions, githubViewExpressionPack, previous, version }
  from '../../../src/packs/github/build-view-expressions.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubViewExpressionCases } from '../../../src/packs/github/view-expression-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const json = (name, root = destination) => JSON.parse(read(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));
const gate = pack => pack.preconditions.find(entry => entry.id === 'cli-view-scope');

test('GitHub view expressions change only the cli-view-scope option branches', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubViewExpressionPack());
  const old = json('pack.yml', previous);
  const restored = structuredClone(pack);
  restored.version = old.version;
  for (const index of expressionBranches) {
    const args = gate(restored).requires_any[index].arguments;
    for (const option of expressionOptions) assert.ok(args.values.includes(option), `${index} ${option}`);
    args.values = args.values.filter(value => !expressionOptions.includes(value));
  }
  assert.deepEqual(restored, old);
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, added]);
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  let changed = 0;
  for (const [name, document] of await retainedCaseFiles()) {
    if (!document) { assert.deepEqual(read(name), read(name, previous), name); continue; }
    // A rewritten file keeps the earlier layout and differs only in the listed expectations.
    const before = read(name, previous).toString();
    assert.equal(JSON.stringify(JSON.parse(before), null, 2) + '\n', before, `${name} layout`);
    assert.equal(read(name).toString(), JSON.stringify(document, null, 2) + '\n', name);
    const old = JSON.parse(before).cases;
    json(name).cases.forEach((row, index) => {
      const expected = row.name in changedRetainedCases ? {...old[index], expected: changedRetainedCases[row.name]} : old[index];
      if (row.name in changedRetainedCases) changed++;
      assert.deepEqual(row, expected, row.name);
    });
  }
  assert.equal(changed, Object.keys(changedRetainedCases).length);
  assert.deepEqual(json(added), githubViewExpressionCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubViewExpressionCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

function run(pack, cases) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {status: result.status, report: JSON.parse(result.stdout || '{}'), stderr: result.stderr};
}

test('Shield decides view expressions and retains earlier GitHub decisions', {skip: !process.env.SHIELD_BINARY},
  async () => {
    for (const name of await caseFileNames(destination)) {
      const {status, report, stderr} = run(path('pack.yml'), path(name));
      assert.equal(status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${stderr}`);
      assert.equal(report.cases.length, json(name).cases.length);
    }
  });

test('The reported slice expression was refused by the previous release', {skip: !process.env.SHIELD_BINARY}, t => {
  const project = mkdtempSync(join(tmpdir(), 'shield-github-view-expression-'));
  t.after(() => rmSync(project, {recursive: true, force: true}));
  const reported = githubViewExpressionCases.cases.find(row => row.name === 'view-expression-slice-in-interpolation-recommended');
  const file = join(project, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: [{...reported, expected: 'deny'}]}));
  const {status, report, stderr} = run(path('pack.yml', previous), file);
  assert.equal(status, 0, JSON.stringify(report) + stderr);
});
