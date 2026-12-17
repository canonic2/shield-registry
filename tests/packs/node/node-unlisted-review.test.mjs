// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { candidate, casesFile, changedFixtures, fallbacks, nodeUnlistedReviewInventory, nodeUnlistedReviewPack, previous, reviewId,
  reviewIds, version } from '../../../src/packs/node/build-unlisted-review.mjs';
import { caseFileNames } from '../../../src/validation/fixture-files.mjs';
import { nodeEngineCasesPath } from '../../../src/packs/node/engine-cases.mjs';
import { nodeUnlistedReviewCases, nodeUnlistedReviewRows } from '../../../src/packs/node/unlisted-review-cases.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import { schemaValidator } from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));
const profiles = ['loose', 'recommended', 'strict'];
// Shield 0.75.0 can't load Baseline 0.21.12, which needs path-reaches-v1.
const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.21.11/pack.yml', import.meta.url));

test('Node unlisted review adds regular twins and keeps the rest of 0.6.10', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await nodeUnlistedReviewPack());
  const old = json('pack.yml', previous);
  const others = rules => rules.filter(rule => !reviewIds.includes(rule.id));
  assert.deepEqual({...pack, version: old.version, rules: others(pack.rules)}, old);
  for (const id of fallbacks) {
    const fallback = old.rules.find(rule => rule.id === id);
    const twin = pack.rules[pack.rules.findIndex(rule => rule.id === id) + 1];
    assert.equal(fallback.fallback, true, id);
    assert.equal(twin.id, reviewId(id));
    // The same rule, regular instead of fallback.
    assert.deepEqual({...twin, id, fallback: true}, fallback, twin.id);
    for (const decision of Object.values(twin.decision)) assert.equal(decision, 'ask', twin.id);
    assert.equal(twin.requirements, undefined, twin.id);
  }
  assert.deepEqual(json('commands.json'), await nodeUnlistedReviewInventory());
  const inventoried = new Set(json('commands.json').commands.flatMap(command => command.rule_ids));
  for (const id of reviewIds) assert.ok(inventoried.has(id), id);
  const added = await casesFile();
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, added]);
  for (const name of ['LICENSE', ...retained.filter(name => name !== changedFixtures.file)])
    assert.deepEqual(read(name), read(name, previous), name);
  // Only the three `yarn --cwd node --version` rows change, from Allow to Ask.
  const [now, before] = [json(changedFixtures.file).cases, json(changedFixtures.file, previous).cases];
  const changed = row => row.name.startsWith(changedFixtures.prefix);
  assert.deepEqual(now.filter(row => !changed(row)), before.filter(row => !changed(row)));
  assert.deepEqual(before.filter(changed).map(row => row.expected), ['allow', 'allow', 'allow']);
  assert.deepEqual(now.filter(changed), before.filter(changed).map(row => ({...row, expected: 'ask'})));
  assert.deepEqual(new Set(now.filter(changed).map(row => row.profile)), new Set(profiles));
  assert.deepEqual(json(added), nodeUnlistedReviewCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeUnlistedReviewCases])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/node/${version}/pack.yml`).length, 1);
});

function run(pack, cases, cwd, extra = []) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', nodeEngineCasesPath(cases), ...extra],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  return {result, report: JSON.parse(result.stdout || '{}')};
}

function evaluate(pack, cases, cwd, extra = []) {
  const {result, report} = run(pack, cases, cwd, extra);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
  return report;
}

const applied = row => (row.evaluation.explanation ?? row.evaluation).matches.filter(match => match.applied).map(match => match.rule_id);

function project(t) {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'shield-unlisted-review-')));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const root = join(temporary, 'project');
  mkdirSync(join(root, 'packages', 'example'), {recursive: true});
  mkdirSync(join(root, '.git'));
  return {temporary, root};
}

// Unlisted commands with a directory option: the twins decide them as written.
const directoryRows = [
  ['yarn-cwd-dedupe', ['yarn', '--cwd', 'packages/example', 'dedupe', 'pg']],
  ['pnpm-dir-dedupe', ['pnpm', '-C', 'packages/example', 'dedupe']],
  ['npm-prefix-dedupe', ['npm', 'dedupe', '--prefix', 'packages/example']],
  // Listed after a retry without the option in 0.6.10; the twin now decides it
  // as written. Run it from the folder instead.
  ['yarn-cwd-install', ['yarn', '--cwd', 'packages/example', 'install']],
];

test('Shield asks for unlisted package-manager commands with and without Baseline', {skip: !process.env.SHIELD_BINARY},
  t => {
    const {temporary, root} = project(t);
    const source = join(temporary, 'cases.json');
    const cases = [...nodeUnlistedReviewCases.cases, ...directoryRows.flatMap(([name, argv]) => profiles.map(profile => ({
      name: `${name}-${profile}`, profile, argv, expected: 'ask'})))];
    writeFileSync(source, JSON.stringify({schema_version: 1, cases}));
    for (const extra of [['--details'], ['--details', '--with-pack', baseline]]) {
      const report = evaluate(path('pack.yml'), source, root, extra);
      assert.equal(report.cases.length, cases.length);
      for (const row of report.cases.filter(row => row.expected === 'ask'))
        assert.ok(applied(row).some(id => reviewIds.includes(id)), `${row.name}: ${applied(row)}`);
    }
  });

test('The previous release denied the reported command with Baseline installed', {skip: !process.env.SHIELD_BINARY}, t => {
  const {temporary, root} = project(t);
  const source = join(temporary, 'reported.json');
  const [, argv] = nodeUnlistedReviewRows.find(([name]) => name === 'reported-yarn-dedupe');
  writeFileSync(source, JSON.stringify({schema_version: 1, cases: [{name: 'reported', profile: 'recommended', argv,
    expected: 'deny'}]}));
  const [row] = evaluate(path('pack.yml', previous), source, root, ['--details', '--with-pack', baseline]).cases;
  // Baseline's fallback refusals and the pack's fallback review tie; Deny wins.
  for (const id of ['shared-review-npm', 'unclassified-argv', 'manager-unlisted'])
    assert.ok(applied(row).includes(id), `${id}: ${applied(row)}`);
});

// Forms the twins must not change: listed operations, Baseline's allowances
// and an explicit Deny. Compared with 0.6.10, alone and with Baseline.
const unchanged = [
  ['yarn', 'install'], ['pnpm', 'install'], ['npm', 'ci'], ['npm', 'init', '-y'], ['yarn', '--version'], ['npm', '-v'],
  ['pnpm', 'publish'], ['yarn', 'dlx', 'cowsay'], ['npm', 'install', '-g', 'pg'], ['npm', 'run', 'build'],
  ['npm', 'get', '//registry.npmjs.org/:_authToken'], ['corepack', 'pnpm', 'install'],
];

test('Listed forms decide as in the previous release', {skip: !process.env.SHIELD_BINARY}, t => {
  const {temporary, root} = project(t);
  const source = join(temporary, 'unchanged.json');
  // Placeholder expectations: the rows are compared between releases.
  const cases = unchanged.flatMap((argv, index) => profiles.map(profile => ({name: `unchanged-${index}-${profile}`, profile,
    argv, expected: 'ask'})));
  writeFileSync(source, JSON.stringify({schema_version: 1, cases}));
  for (const extra of [[], ['--with-pack', baseline]]) {
    const decide = release => run(path('pack.yml', release), source, root, extra).report.cases
      .map(row => [row.name, row.actual]);
    const before = decide(previous);
    assert.equal(before.length, cases.length);
    assert.deepEqual(decide(candidate), before, extra.join(' ') || 'Node alone');
  }
});

test('Shield decides the static fixtures and the retained fixtures', {skip: !process.env.SHIELD_BINARY}, async () => {
  const root = new URL('../../..', import.meta.url).pathname;
  for (const name of await caseFileNames(candidate)) evaluate(path('pack.yml'), path(name), root);
});
