// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, casesFile, minimumShield, nodeScriptPathsInventory, nodeScriptPathsPack, previous, version}
  from '../../../src/packs/node/build-script-paths.mjs';
import {nodeEngineCases, nodeEngineCasesPath} from '../../../src/packs/node/engine-cases.mjs';
import {nodeScriptPathsCases} from '../../../src/packs/node/script-paths-cases.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));
const profiles = ['loose', 'recommended', 'strict'];
const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.21.17/pack.yml', import.meta.url));

test('Node script paths adds rules and keeps the rest of 0.6.11', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await nodeScriptPathsPack());
  const old = json('pack.yml', previous);
  const before = new Set(old.rules.map(rule => rule.id));
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, pack.rules.length);
  const kept = pack.rules.filter(rule => before.has(rule.id));
  // Only the Yarn install rules change, by the two narrower install modes.
  for (const rule of kept) if (/(?:^|-)yarn-install$/.test(rule.id)) assert.equal(rule.conditions.arguments.values.pop().name, '--mode');
  assert.equal(pack.engines.shield, `>=${minimumShield}, <1.0.0`);
  assert.deepEqual({...pack, version: old.version, engines: old.engines, rules: kept, preconditions: pack.preconditions.slice(0, old.preconditions.length)}, old);
  // The registry refuses a larger artifact at publication.
  assert.ok(read('pack.yml').length <= 1_048_576);
  assert.deepEqual(json('commands.json'), await nodeScriptPathsInventory());
  const inventoried = new Set(json('commands.json').commands.flatMap(command => command.rule_ids));
  for (const rule of pack.rules) if (!before.has(rule.id)) assert.ok(inventoried.has(rule.id), rule.id);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(candidate), [...retained, await casesFile()]);
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  for (const name of retained) {
    const document = json(name, previous);
    const cases = nodeEngineCases(document.cases, minimumShield);
    if (cases.every((fixture, index) => fixture === document.cases[index]))
      assert.deepEqual(read(name), read(name, previous), name);
    else assert.deepEqual(json(name), {...document, cases}, name);
  }
  assert.deepEqual(json(await casesFile()), nodeScriptPathsCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, nodeScriptPathsCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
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
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

function project(t) {
  const temporary = realpathSync(mkdtempSync(join(tmpdir(), 'shield-script-paths-')));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const root = join(temporary, 'project');
  mkdirSync(join(root, 'packages', 'example'), {recursive: true});
  mkdirSync(join(root, '.git'));
  return {temporary, root};
}

test('Shield decides script paths with and without Baseline', {skip: !process.env.SHIELD_BINARY}, t => {
  const {temporary, root} = project(t);
  const source = join(temporary, 'cases.json');
  // An absolute folder inside the project decides like the relative one.
  const folder = join(root, 'packages', 'example');
  const absolute = [['pnpm', '--dir', folder, 'run', 'lint'], ['corepack', 'pnpm', '--dir', folder, 'run', 'lint'],
    ['yarn', 'lint', '--config', join(root, 'lint.config.js')]].flatMap((argv, index) => profiles.map(profile => ({
    name: `absolute-${index}-${profile}`, profile, argv, expected: profile === 'strict' ? 'ask' : 'allow'})));
  writeFileSync(source, JSON.stringify({schema_version: 1, cases: [...nodeScriptPathsCases.cases, ...absolute]}));
  for (const extra of [[], ['--with-pack', baseline]]) evaluate(path('pack.yml'), source, root, extra);
});

test('The previous release allowed the reported external configuration', {skip: !process.env.SHIELD_BINARY}, t => {
  const {temporary, root} = project(t);
  const source = join(temporary, 'reported.json');
  const cases = nodeScriptPathsCases.cases.filter(row => /reported-(?:yarn|workspace)-lint-recommended/.test(row.name))
    .map(row => ({...row, expected: 'allow'}));
  assert.equal(cases.length, 2);
  writeFileSync(source, JSON.stringify({schema_version: 1, cases}));
  evaluate(path('pack.yml', previous), source, root);
});

test('Shield decides the static fixtures and the retained fixtures', {skip: !process.env.SHIELD_BINARY}, async () => {
  const root = fileURLToPath(new URL('../../..', import.meta.url));
  for (const name of await caseFileNames(candidate)) evaluate(path('pack.yml'), path(name), root);
});
