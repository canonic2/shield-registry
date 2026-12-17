// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {baselineStatOptionsPack, cases, checkedOperands, clockOption, clockRule, casesFile, isHarmless, openRules, reviewRule, directory, previous, statRule, version}
  from '../../../src/packs/baseline/build-stat-options.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));
const stat = pack => pack.rules.find(rule => rule.id === statRule);
const clock = pack => pack.rules.find(rule => rule.id === clockRule);
const review = pack => pack.rules.find(rule => rule.id === reviewRule).conditions.executable;

test('Baseline lets stat take any option, harmless programs skip the unparsed-form review, and retains everything else', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await baselineStatOptionsPack());
  assert.equal(stat(pack).conditions.arguments.unknown_options, 'skip');
  assert.equal(stat(old).conditions.arguments.unknown_options, undefined);
  assert.deepEqual(review(pack).one_of, review(old).one_of.filter(name => !isHarmless(name)));
  for (const name of ['date', '/bin/date', 'uname', 'sleep']) assert.ok(!review(pack).one_of.includes(name), name);
  const option = pack.rules[pack.rules.indexOf(clock(pack)) + 1];
  assert.equal(option.id, clockOption.id);
  assert.deepEqual(option.conditions.arguments, clockOption.conditions.arguments);
  assert.deepEqual(option.conditions.executable, clock(pack).conditions.executable);
  for (const name of ['bash', 'sudo', 'curl', 'cp', 'ps', 'pgrep', 'ipconfig', 'shasum']) assert.ok(review(pack).one_of.includes(name), name);
  // Only stat's unknown options, the review's programs, the added -s rule and the version change.
  const restored = structuredClone({...pack, version: old.version});
  delete stat(restored).conditions.arguments.unknown_options;
  review(restored).one_of = review(old).one_of;
  restored.rules = restored.rules.filter(rule => rule.id !== clockOption.id);
  // Each checked-operand rule follows its portable rule, reads the same paths and
  // takes unlisted options; the open rules only stop refusing them.
  for (const id of Object.keys(checkedOperands)) {
    const at = pack.rules.findIndex(rule => rule.id === id);
    const added = pack.rules[at + 1];
    assert.equal(added.id, `${id}-checked-operands`);
    assert.equal(added.conditions.arguments.unknown_options, 'skip');
    assert.deepEqual(added.conditions.argument_paths.operands.path, pack.rules[at].requirements.targets.all);
    restored.rules = restored.rules.filter(rule => rule.id !== added.id);
  }
  for (const id of Object.keys(openRules)) {
    const index = restored.rules.findIndex(rule => rule.id === id);
    assert.equal(restored.rules[index].conditions.arguments.unknown_options, 'skip');
    restored.rules[index] = old.rules.find(rule => rule.id === id);
  }
  assert.deepEqual(restored, old);
  const retained = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...retained, await casesFile()]);
  for (const name of ['LICENSE', 'commands.json', ...retained]) assert.equal(read(name), read(name, previous), name);
  assert.deepEqual(json(await casesFile()), cases);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

function run(cases, cwd) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', path('pack.yml'), '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failures = report.cases?.filter(row => !row.passed);
  assert.equal(result.status, 0, JSON.stringify(failures ?? report) + result.stderr);
}

test('stat accepts any option and harmless programs run unparsed forms on a project file', {skip: !process.env.SHIELD_BINARY}, t => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'shield-stat-options-')));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  writeFileSync(join(root, 'package.json'), '{}\n');
  for (const folder of ['.hub', '.claude']) mkdirSync(join(root, folder));
  writeFileSync(join(root, '.hub', 'receipts.json'), '{}\n');
  writeFileSync(join(root, '.claude', 'settings.json'), '{}\n');
  const file = join(root, 'cases.json');
  writeFileSync(file, JSON.stringify(cases));
  run(file, root);
});

test('Shield admits the pack and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of await caseFileNames(directory)) run(path(name));
});
