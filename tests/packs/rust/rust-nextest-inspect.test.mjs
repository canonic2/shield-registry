// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { destination, guide, previous, rustNextestInspectCases, rustNextestInspectPack } from '../../../src/packs/rust/build-nextest-inspect.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFileSync(new URL(name, root));

test('Rust 0.2.11 adds read-only Nextest rules and leaves 0.2.10 rules unchanged', async () => {
  const pack = JSON.parse(read('pack.yml'));
  assert.deepEqual(pack, await rustNextestInspectPack());
  assert.equal(read('README.md').toString(), guide);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));

  const old = JSON.parse(read('pack.yml', previous));
  const added = pack.rules.filter(rule => /-nextest-(?:inspect|show-config-version)$/.test(rule.id));
  assert.equal(added.length, 12);
  assert.deepEqual(pack.rules.filter(rule => !added.includes(rule)), old.rules);
  for (const rule of added) {
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'allow'}, rule.id);
    assert.deepEqual(rule.conditions.cwd, {within: {root: 'write'}}, rule.id);
    if (rule.requirements) assert.deepEqual(rule.requirements.argument_paths.grammar, rule.conditions.arguments, rule.id);
    else assert.ok(![...rule.conditions.arguments.values, ...rule.conditions.arguments.leading?.values ?? []]
      .some(option => /path|file/.test(option)), rule.id);
  }

  const inherited = await caseFileNames(previous);
  for (const name of ['LICENSE', 'commands.json', ...inherited]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(await caseFileNames(destination), [...inherited, `cases-${inherited.length + 1}.json`]);
  assert.deepEqual(JSON.parse(read(`cases-${inherited.length + 1}.json`)), await rustNextestInspectCases());
  const manifest = JSON.parse(read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(path => path === 'packs/canonic/rust/0.2.11/pack.yml').length, 1);
});

test('Shield applies the 0.2.11 decisions, including every inherited fixture, in every profile',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    for (const name of await caseFileNames(destination)) {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack',
        fileURLToPath(new URL('pack.yml', destination)), '--cases', fileURLToPath(new URL(name, destination))],
      {encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, name + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
      assert.equal(report.cases.length, JSON.parse(read(name)).cases.length, name);
      t.diagnostic(`${name}: verified ${report.cases.length} Rust decisions.`);
    }
  });
