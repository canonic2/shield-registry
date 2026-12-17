// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, githubLabelSearchPack, labelCasesFile, previous } from '../../../src/packs/github/build-label-search.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { githubLabelSearchCases } from '../../../src/packs/github/label-search-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));
const path = (name, root = destination) => fileURLToPath(new URL(name, root));

test('GitHub label search changes only the label-list gate and its guidance', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await githubLabelSearchPack());
  const old = JSON.parse(read('pack.yml', previous));
  const gate = document => document.preconditions.find(rule => rule.id === 'cli-scope');
  const restored = structuredClone(pack);
  restored.version = old.version;
  const findLabelList = ({arguments: args}) => args?.kind === 'options' && args.prefix[0] === 'label' && args.prefix[1] === 'list';
  const labelList = gate(restored).requires_any.find(findLabelList);
  assert.ok(labelList.arguments.values.includes('--search'));
  assert.ok(labelList.arguments.values.includes('-S'));
  labelList.arguments.values = gate(old).requires_any.find(findLabelList).arguments.values;
  gate(restored).on_unmet.message = gate(old).on_unmet.message;
  assert.deepEqual(restored, old);
  assert.deepEqual(pack.rules.find(rule => rule.id === 'read-options').agents.codex.prefixes, [['gh', 'label', 'list']]);
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    assert.deepEqual(read(name), read(name, previous), name);
  }
  assert.deepEqual(JSON.parse(read(labelCasesFile)), githubLabelSearchCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, githubLabelSearchCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  assert.ok(JSON.parse(read('../../../release.json', import.meta.url)).packs.includes(`packs/${pack.id}/${pack.version}/pack.yml`));
});

test('Shield accepts literal label filters while enforcing repository scope and issue search limits',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    const checks = (await caseFileNames(destination)).map(name => [name, []]);
    checks.push([labelCasesFile, ['--with-pack', path('../../../packs/canonic/baseline/0.21.9/pack.yml', import.meta.url)]]);
    for (const [name, extra] of checks) {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'),
        '--cases', path(name), ...extra], {encoding: 'utf8', timeout: 120_000, maxBuffer: 32 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, `${name}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
      assert.equal(report.cases.length, JSON.parse(read(name)).cases.length);
    }
  });
