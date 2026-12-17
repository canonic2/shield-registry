// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {appliedRule, shellSyntaxCheckCases} from '../../../src/packs/baseline/shell-syntax-check-cases.mjs';
import {destination, fixtureName, guide, previous, shellSyntaxCheckRelease} from '../../../src/packs/baseline/build-shell-syntax-check.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (file, root = destination) => readFile(new URL(file, root), 'utf8');
const packPath = fileURLToPath(new URL('pack.yml', destination));
const newRules = ['shell-syntax-check', 'bash-syntax-check-options'];

test('Baseline shell syntax check candidate reproduces and retains existing rules and fixtures', async () => {
  const release = await shellSyntaxCheckRelease();
  const pack = JSON.parse(await read('pack.yml'));
  assert.deepEqual(pack, release['pack.yml']);
  assert.deepEqual(JSON.parse(await read('commands.json')), release['commands.json']);
  const prior = JSON.parse(await read('pack.yml', previous));
  assert.deepEqual(pack.rules.filter(rule => !newRules.includes(rule.id)), prior.rules);
  assert.deepEqual(pack.rules.slice(-2).map(rule => rule.id), newRules);
  assert.equal(await read('README.md'), guide);

  const fixture = await fixtureName();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(destination), [...retained, fixture]);
  for (const file of ['LICENSE', ...retained]) assert.equal(await read(file), await read(file, previous), file);
  assert.deepEqual(JSON.parse(await read(fixture)), shellSyntaxCheckCases());

  const manifest = JSON.parse(await read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(file => file === `packs/${pack.id}/${pack.version}/pack.yml`).length, 1);
  const validate = schemaValidator(schema);
  for (const document of [pack, shellSyntaxCheckCases()])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
});

test('Production Shield allows parse-only shell syntax checks of approved scripts and keeps other forms',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-shell-syntax-check-')));
    t.after(() => rmSync(root, {recursive: true, force: true}));
    const project = join(root, 'project');
    for (const relative of ['scripts/setup.sh', '.ssh/hook.sh', '../outside.sh']) {
      const file = join(project, relative);
      mkdirSync(dirname(file), {recursive: true});
      writeFileSync(file, 'echo fixture\n');
    }
    const run = (cases, cwd = project) => {
      const result = spawnSync(process.env.SHIELD_BINARY,
        ['__internal', 'test-pack', '--pack', packPath, '--cases', cases, '--details'],
        {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 64 * 1024 * 1024});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
      assert.equal(report.passed, true, cases);
      return report;
    };

    const fixture = shellSyntaxCheckCases();
    const path = join(root, 'cases.json');
    writeFileSync(path, JSON.stringify(fixture));
    const report = run(path);
    assert.equal(report.cases.length, fixture.cases.length);
    for (const row of report.cases) {
      const applied = row.evaluation.matches.filter(match => match.applied).map(match => match.rule_id);
      const rule = appliedRule[row.name.replace(/-(?:loose|recommended|strict)$/, '')];
      // A plain `bash -n` also fits bash's rule, whose options are optional; both allow.
      if (rule) assert.ok(applied.includes(rule) && applied.every(id => newRules.includes(id)), `${row.name}: ${applied}`);
      else assert.ok(!applied.some(id => newRules.includes(id)), row.name);
    }

    // The retained fixtures still pass against the new pack, from the registry root as before.
    const registry = fileURLToPath(new URL('../../..', import.meta.url));
    for (const name of await caseFileNames(previous)) run(fileURLToPath(new URL(name, destination)), registry);
  });
