import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {assignment, awkProgramPack, caseFiles, directory, effects, fallbackRule, guide, guidance, previous, program,
  programRule, readRule, stdinProgramRule, stdinRule, version} from '../../../src/packs/baseline/build-awk-programs.mjs';
import {awkProgramCases} from '../../../src/packs/baseline/awk-program-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselineFixtures} from '../../../test-support/published-baseline-fixtures.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root), 'utf8');
const json = (name, root = directory) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('Baseline adds the two awk program rules and changes only the fallback guidance', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await awkProgramPack());
  assert.equal(read('README.md'), guide());
  const restored = structuredClone({...pack, version: old.version});
  for (const [after, id] of [[readRule, programRule], [stdinRule, stdinProgramRule]]) {
    const at = restored.rules.findIndex(rule => rule.id === id);
    assert.equal(restored.rules[at - 1].id, after);
    const [added] = restored.rules.splice(at, 1);
    assert.equal(added.decision, 'allow');
    const grammars = [added.conditions.arguments, added.conditions.argument_paths?.grammar].filter(Boolean);
    for (const grammar of grammars) {
      assert.deepEqual(grammar.prefix, [program]);
      assert.deepEqual(grammar.leading.values.at(-1), assignment);
    }
  }
  // Operands get the same path check read-awk gives them.
  const checked = pack.rules.find(rule => rule.id === programRule).conditions.argument_paths.operands.path;
  assert.deepEqual(checked, pack.rules.find(rule => rule.id === readRule).requirements.targets.all);
  assert.equal(pack.rules.find(rule => rule.id === stdinProgramRule).conditions.arguments.operands, false);
  const fallback = restored.rules.find(rule => rule.id === fallbackRule);
  assert.equal(fallback.guidance.message, guidance);
  fallback.guidance.message = old.rules.find(rule => rule.id === fallbackRule).guidance.message;
  assert.deepEqual(restored, old);
  // The fixtures are 0.21.23's files unchanged, then the awk program cases.
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const retained = await caseFileNames(previous);
  for (const name of retained) assert.equal(read(name), read(name, previous), name);
  assert.deepEqual(files.at(-1)[1], awkProgramCases);
  assert.equal(files.length, retained.length + 1);
  for (const name of ['LICENSE', 'commands.json']) assert.equal(read(name), read(name, previous), name);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

test('The effect pattern separates filters from programs with other effects', () => {
  const risky = new RegExp(`^(?:${effects.replace('(?s)', '')})$`, 's');
  for (const text of ['{print $1}', '/acme/{print "x"; next} {print}', 'NR >= 3', "BEGIN {n = 0}\nEND {print n}", ''])
    assert.equal(risky.test(text), false, text);
  for (const text of ['{print > "f"}', '{print >> "f"}', '{print $1>$2}', '{print >\n"f"}', '$1 >', 'BEGIN{system("id")}',
    '{print | "sh"}', '"date" | getline', 'BEGIN{ARGV[1]="x"}', 'BEGIN{print ENVIRON["HOME"]}', '@include "x"', '--', '-f'])
    assert.equal(risky.test(text), true, text);
});

function run(cases, cwd, pack = path('pack.yml')) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {cwd, encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
}

test('Shield allows awk filters and asks for programs with other effects', {skip: !process.env.SHIELD_BINARY}, t => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'shield-awk-programs-')));
  t.after(() => rmSync(parent, {recursive: true, force: true}));
  const root = join(parent, 'project');
  mkdirSync(join(root, '.ssh'), {recursive: true});
  for (const name of ['README.md', 'acme.awk', '.ssh/config']) writeFileSync(join(root, name), 'acme\n');
  const file = join(root, 'cases.json');
  writeFileSync(file, JSON.stringify(awkProgramCases));
  run(file, root);
  // 0.21.23 asked for the reported filter and variable forms.
  const earlier = join(parent, 'previous.json');
  writeFileSync(earlier, read('pack.yml', previous));
  const reported = awkProgramCases.cases.filter(row => ['awk-program-match-next', 'awk-program-variable'].includes(row.name))
    .map(row => ({...row, expected: 'ask'}));
  writeFileSync(file, JSON.stringify({...awkProgramCases, cases: reported}));
  run(file, root, earlier);
});

test('Shield admits the pack and retains earlier Baseline decisions', {skip: !process.env.SHIELD_BINARY}, async t => {
  const admitted = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'validate', '--pack', path('pack.yml')],
    {encoding: 'utf8', timeout: 60_000});
  assert.equal(admitted.status, 0, admitted.stdout + admitted.stderr);
  for (const name of await caseFileNames(directory)) run(baselineFixtures(t, path(name)));
});

test('Every retained fixture document is in format 2', async () => {
  for (const document of await caseDocuments(directory)) assert.equal(document.schema_version, 2);
});
