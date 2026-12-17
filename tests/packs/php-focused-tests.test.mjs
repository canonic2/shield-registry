// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedRules, candidate, casesFile, phpFocusedTestsInventory, phpFocusedTestsPack, previous, version}
  from '../../src/packs/php/build-focused-tests.mjs';
import {casesFor, focusedTestCases, projectRows} from '../../src/packs/php/focused-test-cases.mjs';
import {candidate as baseline} from '../../src/packs/baseline/build-local-files.mjs';
import {caseFileNames} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('PHP focused tests adds four rules and keeps the rules of 0.1.1', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await phpFocusedTestsPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), addedRules);
  assert.deepEqual(json('commands.json'), await phpFocusedTestsInventory());
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  for (const name of ['LICENSE', ...retained]) assert.deepEqual(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), focusedTestCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, focusedTestCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/php/${version}/pack.yml`).length, 1);
});

function run(pack, cases, {cwd = fileURLToPath(new URL('../..', import.meta.url)), withBaseline = false} = {}) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases,
    ...(withBaseline ? ['--with-pack', path('pack.yml', baseline)] : [])],
  {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield retains earlier PHP decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('Laravel tests reach review beside Baseline', {skip: !process.env.SHIELD_BINARY}, async t => {
  const name = await casesFile();
  assert.equal(run(path('pack.yml'), path(name), {withBaseline: true}).cases.length, json(name).cases.length);
  const root = mkdtempSync(join(tmpdir(), 'shield-php-artisan-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const cases = join(root, 'cases.json');
  writeFileSync(cases, JSON.stringify({schema_version: 1, cases: focusedTestCases.cases
    .filter(row => /-artisan(?:-filter)?-recommended$/.test(row.name)).map(row => ({...row, expected: 'deny'}))}));
  assert.equal(run(path('pack.yml', previous), cases, {withBaseline: true}).cases.length, 2);
});

test('Composer runners in vendor keep their allowance and another program asks', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'shield-php-runner-')));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const program = (root, name) => {
    mkdirSync(dirname(join(root, name)), {recursive: true});
    writeFileSync(join(root, name), '#!/usr/bin/env php\n', {mode: 0o755});
  };
  const installs = {
    // Composer 2.2 and later write a proxy script; earlier versions link the package's own.
    proxy: [root => program(root, 'vendor/bin/phpunit'), 'allow'],
    link: [root => {
      program(root, 'vendor/phpunit/phpunit/phpunit');
      mkdirSync(join(root, 'vendor/bin'));
      symlinkSync('../phpunit/phpunit/phpunit', join(root, 'vendor/bin/phpunit'));
    }, 'allow'],
    // A worktree that shares another checkout's dependencies.
    shared: [root => {
      program(temporary, 'main/vendor/bin/phpunit');
      symlinkSync('../main/vendor', join(root, 'vendor'));
    }, 'allow'],
    replaced: [root => {
      program(root, 'scripts/deploy');
      mkdirSync(join(root, 'vendor/bin'), {recursive: true});
      symlinkSync('../../scripts/deploy', join(root, 'vendor/bin/phpunit'));
    }, 'ask'],
  };
  for (const [name, [install, expected]] of Object.entries(installs)) {
    const root = join(temporary, name);
    mkdirSync(join(root, 'tests'), {recursive: true});
    writeFileSync(join(root, 'tests/ExampleTest.php'), '<?php\n');
    install(root);
    const cases = join(temporary, `${name}.json`);
    writeFileSync(cases, JSON.stringify(casesFor([
      [name, './vendor/bin/phpunit --filter testExample tests/ExampleTest.php', [expected, expected, 'deny']]])));
    for (const withBaseline of [false, true]) assert.equal(run(path('pack.yml'), cases, {cwd: root, withBaseline}).cases.length, 3);
  }
});

test('Shield allows named project test files and reviews the rest', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-php-tests-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  for (const name of ['vendor/bin/phpunit', 'tests/ExampleTest.php', '.git/ExampleTest.php']) {
    mkdirSync(dirname(join(root, name)), {recursive: true});
    writeFileSync(join(root, name), '<?php\n');
  }
  const cases = join(root, 'cases.json');
  const rows = projectRows.filter(([name]) => name !== 'other-runner');
  writeFileSync(cases, JSON.stringify(casesFor(projectRows)));
  assert.equal(run(path('pack.yml'), cases, {cwd: root}).cases.length, projectRows.length * 3);
  // Baseline keeps the same decisions for the commands this pack owns.
  writeFileSync(cases, JSON.stringify(casesFor(rows)));
  assert.equal(run(path('pack.yml'), cases, {cwd: root, withBaseline: true}).cases.length, rows.length * 3);
  writeFileSync(cases, JSON.stringify(casesFor([['file', projectRows[0][1], ['ask', 'ask', 'deny']]])));
  assert.equal(run(path('pack.yml', previous), cases, {cwd: root}).cases.length, 3);
});
