// Pack format 1: these releases are checked without Shield, which reads only format 2.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {commands, discoveryCommands, phpPack} from '../../src/packs/php/policy.mjs';
import {phpCases, phpTestRunnerCases, toolRequests} from '../../src/packs/php/cases.mjs';
import {directory, guide} from '../../src/packs/php/build.mjs';
import {splitCaseFiles, caseFileNames} from '../../src/validation/fixture-files.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';

function casesForRelease() {
  const {cases} = phpCases();
  return {schema_version: 1, cases: [...cases, ...phpTestRunnerCases().cases]};
}

test('PHP and Laravel sources reproduce with valid policy, fixtures and discovery', async () => {
  const pack = phpPack();
  const validate = schemaValidator(schema);
  const fixtures = splitCaseFiles(casesForRelease());
  assert.deepEqual(await caseFileNames(directory), fixtures.map(([file]) => file));
  for (const [file, document] of [['pack.yml', pack], ...fixtures]) {
    const bytes = readFileSync(new URL(file, directory));
    assert.ok(bytes.length <= 1_048_576);
    assert.deepEqual(JSON.parse(bytes), document);
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
  assert.equal(readFileSync(new URL('README.md', directory), 'utf8'), guide());
  assert.equal(readFileSync(new URL('LICENSE', directory), 'utf8'), readFileSync(new URL('../../LICENSE', import.meta.url), 'utf8'));
  const ids = pack.rules.map(rule => rule.id);
  assert.equal(new Set(ids).size, ids.length);
  const inventory = JSON.parse(readFileSync(new URL('commands.json', directory)));
  assert.deepEqual(inventory.commands.map(row => row.name), commands);
  assert.deepEqual(inventory.commands.flatMap(row => row.rule_ids).sort(), [...ids].sort());
  assert.deepEqual([...toolRequests.map(([name]) => name), 'php', 'composer', 'artisan'].sort(), [...commands].sort());
  const manifest = JSON.parse(readFileSync(new URL('../../release.json', import.meta.url)));
  assert.equal(manifest.packs.filter(path => path === `packs/${pack.id}/${pack.version}/pack.yml`).length, 1);
  assert.deepEqual(manifest.commands[pack.id], discoveryCommands);
  const previous = new URL('../0.1.0/pack.yml', directory);
  assert.deepEqual(phpPack('0.1.0'), JSON.parse(readFileSync(previous)));
});

test('Shield verifies every independent PHP and Laravel decision', {skip: !process.env.SHIELD_BINARY}, async t => {
  let count = 0;
  for (const file of await caseFileNames(directory)) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', new URL('pack.yml', directory).pathname,
      '--cases', new URL(file, directory).pathname], {encoding: 'utf8', timeout: 30000, maxBuffer: 8 * 1024 * 1024});
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0, JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
    assert.equal(report.passed, true);
    assert.equal(report.cases.length, JSON.parse(readFileSync(new URL(file, directory))).cases.length);
    count += report.cases.length;
  }
  assert.equal(count, casesForRelease().cases.length);
  t.diagnostic(`Evaluated ${count} independent decisions.`);
});

test('Baseline yields to explicit PHP test runner review and still denies unrelated executables',
  {skip: !process.env.SHIELD_BINARY}, t => {
    const owner = mkdtempSync(join(tmpdir(), 'shield-php-runners-'));
    t.after(() => rmSync(owner, {recursive: true, force: true}));
    const cases = join(owner, 'cases.json');
    writeFileSync(cases, JSON.stringify(phpTestRunnerCases(true)));
    for (const version of ['0.21.9', '0.21.10']) {
      const baseline = new URL(`../../packs/canonic/baseline/${version}/pack.yml`, import.meta.url);
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
        '--pack', new URL('pack.yml', directory).pathname, '--cases', cases, '--with-pack', baseline.pathname],
      {encoding: 'utf8', timeout: 30000});
      assert.ifError(result.error);
      const report = JSON.parse(result.stdout || '{}');
      assert.equal(result.status, 0, `${version}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
      assert.equal(report.cases.length, phpTestRunnerCases(true).cases.length);
    }
  });
