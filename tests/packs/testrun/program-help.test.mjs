import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, directory, executables, guide, previous, programHelpInventory, programHelpPack, version}
  from '../../../src/packs/testrun/build-program-help.mjs';
import {helpForms, programHelpCases} from '../../../src/packs/testrun/program-help-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {format2Cases, format2Pack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));
const helpFlags = ['--help', '-h'];
const helpIds = executables.flatMap(id => [`${id}-help-suite`, `${id}-help-snapshots`]);
const optionIds = executables.flatMap(id => ['connect', 'act', 'save'].map(name => `${id}-program-${name}`));

test('the candidate changes only help and keeps every earlier artifact', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await programHelpPack());
  // Compared in format 2: each 0.2.23 rule with its Recommended decision.
  const old = format2Pack(json('pack.yml', previous));
  const added = pack.rules.filter(rule => helpIds.includes(rule.id));
  assert.equal(added.length, helpIds.length);
  for (const rule of added) {
    assert.equal(rule.decision, 'allow', rule.id);
    assert.deepEqual(rule.conditions.arguments.require_any, helpFlags, rule.id);
    const review = old.rules.find(entry => entry.id === rule.id.replace('-help-', '-program-'));
    assert.deepEqual(rule.conditions.executable, review.conditions.executable, rule.id);
  }
  // Without the help rules and the help exclusions, this is 0.2.23.
  const retained = pack.rules.filter(rule => !helpIds.includes(rule.id));
  for (const rule of retained.filter(rule => optionIds.includes(rule.id))) {
    const grammar = rule.conditions.arguments;
    assert.deepEqual(grammar.forbid, helpFlags, rule.id);
    delete grammar.forbid;
    grammar.flags = grammar.flags.filter(flag => !helpFlags.includes(flag));
  }
  assert.deepEqual({...pack, version: old.version, rules: retained}, old);

  const inventory = json('commands.json');
  assert.deepEqual(inventory, await programHelpInventory());
  const listed = inventory.commands.flatMap(command => command.rule_ids);
  assert.deepEqual(listed.filter(id => helpIds.includes(id)).sort(), [...helpIds].sort());
  for (const command of inventory.commands) command.rule_ids = command.rule_ids.filter(id => !helpIds.includes(id));
  assert.deepEqual(inventory, json('commands.json', previous));

  assert.equal(read('README.md').toString(), guide(pack));
  // The fixtures are the Recommended cases of 0.2.23 and the help cases, in order.
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const recommended = [...await caseDocuments(previous), programHelpCases].flatMap(document => document.cases)
    .filter(row => row.profile === 'recommended')
    .map(({profile, variables, ...row}) => ({...row, ...(variables ? {settings: variables} : {})}));
  assert.deepEqual(files.flatMap(([, document]) => document.cases), recommended);
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  const validate = schemaValidator(schema);
  for (const doc of [pack, ...files.map(([, cases]) => cases)]) assert.equal(validate(doc), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/testrun/${version}/pack.yml`).length, 1);
});

async function shield(args) {
  const result = await new Promise(resolve => execFile(process.env.SHIELD_BINARY, ['__internal', ...args],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 16 * 1024 * 1024},
    (error, stdout, stderr) => resolve({status: error ? error.code ?? error.signal : 0, stdout, stderr})));
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed)
    .map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
  return report;
}

// Local releases supply Shield. CI runs the checks above.
// The retained files are large, so a few run at a time.
test('Shield admits the candidate and decides every fixture',
  {skip: !process.env.SHIELD_BINARY, concurrency: 3}, async t => {
  await shield(['validate', '--pack', path('pack.yml')]);
  await Promise.all((await caseFileNames(directory)).map(file => t.test(file, async () => {
    const report = await shield(['test-pack', '--pack', path('pack.yml'), '--cases', path(file)]);
    assert.equal(report.cases.length, json(file).cases.length, file);
  })));
});

test('0.2.23 asked about every help form and decided the rest the same way',
  {skip: !process.env.SHIELD_BINARY}, async t => {
  const base = mkdtempSync(join(tmpdir(), 'testrun-program-help-'));
  t.after(() => rmSync(base, {recursive: true, force: true}));
  const cases = join(base, 'cases.json');
  const before = programHelpCases.cases.map(row => row.name.includes('-allow-') ? {...row, expected: 'ask'} : row);
  assert.equal(before.filter((row, index) => row !== programHelpCases.cases[index]).length, helpForms.length * 9);
  writeFileSync(cases, JSON.stringify(format2Cases({schema_version: 1, cases: before})));
  // 0.2.23 in format 2, with its Recommended decisions.
  const earlier = join(base, 'previous.json');
  writeFileSync(earlier, JSON.stringify(format2Pack(json('pack.yml', previous))));
  await shield(['test-pack', '--pack', earlier, '--cases', cases]);
});
