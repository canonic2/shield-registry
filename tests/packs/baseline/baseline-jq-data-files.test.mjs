// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {jqDataFileCases} from '../../../src/packs/baseline/jq-data-file-cases.mjs';
import {shieldProposalReplacementCases} from '../../../src/packs/baseline/shield-cases.mjs';
import {destination, fixtureName, guide, jqDataFileRelease, previous} from '../../../src/packs/baseline/build-jq-data-files.mjs';
import {fixtureName as shellSyntaxFixture} from '../../../src/packs/baseline/build-shell-syntax-check.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = destination) => readFile(new URL(name, root), 'utf8');
const registry = fileURLToPath(new URL('../../..', import.meta.url));

test('Baseline jq data-file candidate reproduces and scopes changes to jq review', async () => {
  const candidate = await jqDataFileRelease();
  for (const [name, document] of Object.entries(candidate)) {
    assert.deepEqual(JSON.parse(await read(name)), document, name);
  }

  const pack = candidate['pack.yml'];
  const oldPack = JSON.parse(await read('pack.yml', previous));
  const review = oldPack.rules.find(rule => rule.id === 'jq-load-or-read-environment');
  review.conditions.arguments.any_of = review.conditions.arguments.any_of.filter(
    value => value !== '--rawfile' && value !== '--slurpfile',
  );
  assert.equal(pack.engines.shield, '>=0.77.3, <1.0.0');
  assert.deepEqual({...pack, version: oldPack.version, engines: oldPack.engines}, oldPack);

  const retained = await caseFileNames(previous);
  const fixture = await fixtureName();
  const proposals = await fixtureName(2);
  assert.deepEqual(await caseFileNames(destination), [...retained, fixture, proposals]);
  for (const name of ['LICENSE', 'commands.json', ...retained.slice(1)]) {
    assert.equal(await read(name), await read(name, previous), name);
  }
  const oldCases = JSON.parse(await read('cases.json', previous));
  const changed = oldCases.cases.find(row => row.name === 'jq-slurp-file-recommended');
  assert.deepEqual(changed.argv, ['jq', '--slurpfile', 'data', 'package.json', '$data']);
  assert.equal(changed.expected, 'ask');
  changed.expected = 'allow';
  assert.deepEqual(candidate['cases.json'], oldCases);
  assert.deepEqual(JSON.parse(await read(fixture)), jqDataFileCases());
  assert.deepEqual(JSON.parse(await read(proposals)), shieldProposalReplacementCases());
  assert.equal(await read('README.md'), guide);

  const manifest = JSON.parse(await read('../../../release.json', import.meta.url));
  assert.equal(manifest.packs.filter(file => file === `packs/${pack.id}/${pack.version}/pack.yml`).length, 1);
  const validate = schemaValidator(schema);
  for (const document of [pack, jqDataFileCases(), shieldProposalReplacementCases()]) {
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  }
});

function evaluate(root, cases, {details = false, cwd = registry} = {}) {
  const result = spawnSync(process.env.SHIELD_BINARY, [
    '__internal', 'test-pack', '--pack', fileURLToPath(new URL('pack.yml', root)),
    '--cases', cases, ...(details ? ['--details'] : []),
  ], {cwd, encoding: 'utf8', timeout: 120_000, maxBuffer: 16 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  assert.equal(result.status, 0, result.stderr + JSON.stringify(report.cases?.filter(row => !row.passed) ?? report));
  assert.equal(report.passed, true, cases);
  return report;
}

test('Production Shield checks both jq data-file flags and retains existing review boundaries',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const fixture = await fixtureName();
    const report = evaluate(destination, fileURLToPath(new URL(fixture, destination)), {details: true});
    for (const row of report.cases) {
      if (row.expected === 'allow') {
        const matches = row.evaluation.matches ??
          row.evaluation.analysis_coverage.operations[0].evaluation.evaluation.matches;
        assert.ok(matches.some(match => match.applied && match.rule_id === 'read-jq-filters'), row.name);
      }
    }

    const owner = mkdtempSync(join(tmpdir(), 'baseline-jq-data-files-'));
    t.after(() => rmSync(owner, {recursive: true, force: true}));
    const comparison = join(owner, 'published-cases.json');
    const cases = jqDataFileCases();
    writeFileSync(comparison, JSON.stringify({
      ...cases, cases: cases.cases.map(row => ({...row, expected: 'ask'})),
    }));
    evaluate(previous, comparison);
    // The preceding release's shell fixture needs its test-owned script.
    const shellFixture = await shellSyntaxFixture();
    const project = join(owner, 'project');
    mkdirSync(join(project, 'scripts'), {recursive: true});
    writeFileSync(join(project, 'scripts', 'setup.sh'), 'echo fixture\n');
    for (const name of await caseFileNames(previous)) {
      evaluate(destination, fileURLToPath(new URL(name, destination)), {
        cwd: name === shellFixture ? project : registry,
      });
    }
  });

test('Production Shield preserves proposal preparation and approval boundaries in the candidate',
  {skip: !process.env.SHIELD_BINARY}, async () => {
    const fixture = fileURLToPath(new URL(await fixtureName(2), destination));
    assert.equal(evaluate(destination, fixture).cases.length, shieldProposalReplacementCases().cases.length);
  });
