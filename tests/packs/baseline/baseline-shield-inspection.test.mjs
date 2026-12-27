import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, directory, guide, previous, replacedCases, ruleIds, shieldInspectionPack, version}
  from '../../../src/packs/baseline/build-shield-inspection.mjs';
import {shieldInspectionCliCases} from '../../../src/packs/baseline/shield-inspection-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {baselineFixtures} from '../../../test-support/published-baseline-fixtures.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only adds read-only Shield commands to 0.21.25', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await shieldInspectionPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  const added = pack.rules.slice(old.rules.length);
  assert.deepEqual(added.map(rule => rule.id), ruleIds);
  // Shield's unlisted commands stay denied, and no added rule names a copy of Shield.
  const help = old.rules.find(rule => rule.id === 'shield-help');
  for (const rule of added) {
    assert.deepEqual(rule.conditions.executable, help.conditions.executable, rule.id);
    assert.equal(rule.on_unmet.decision, 'ask', rule.id);
  }
  assert.deepEqual({...pack, version: null, capabilities: null, rules: null}, {...old, version: null, capabilities: null, rules: null});
  assert.deepEqual(pack.capabilities.filter(name => !old.capabilities.includes(name)), ['interleaved-leading-v1', 'prefix-leading-v1']);

  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const retained = (await caseDocuments(previous)).flatMap(document => document.cases);
  assert.deepEqual(files.slice(0, -1).flatMap(([, document]) => document.cases),
    retained.filter(row => !replacedCases.includes(row.name)));
  assert.deepEqual(files.at(-1)[1], shieldInspectionCliCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/baseline/${version}/pack.yml`).length, 1);
});

async function shield(args) {
  const result = await new Promise(resolve => execFile(process.env.SHIELD_BINARY, ['__internal', ...args],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024},
    (error, stdout, stderr) => resolve({status: error ? error.code ?? error.signal : 0, stdout, stderr})));
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed)
    .map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, JSON.stringify(failed ?? report, null, 1) + result.stderr);
  return report;
}

// Local releases supply Shield. CI runs the checks above.
test('Shield admits the candidate and decides every fixture',
  {skip: !process.env.SHIELD_BINARY, concurrency: 3}, async t => {
  await shield(['validate', '--pack', path('pack.yml')]);
  await Promise.all((await caseFileNames(directory)).map(file => t.test(file, async () => {
    const report = await shield(['test-pack', '--pack', path('pack.yml'), '--cases', baselineFixtures(t, path(file))]);
    assert.equal(report.cases.length, json(file).cases.length, file);
  })));
});
