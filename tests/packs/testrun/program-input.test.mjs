import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, directory, gatedRules, guide, previous, programInputPack, replacedCases, setting, settingDeclaration, version}
  from '../../../src/packs/testrun/build-program-input.mjs';
import {programInputCases} from '../../../src/packs/testrun/program-input-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only puts the program input reviews behind program_input', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await programInputPack());
  const old = json('pack.yml', previous);
  assert.equal(old.settings[setting], undefined);
  assert.deepEqual(pack.settings[setting], settingDeclaration);
  assert.equal(settingDeclaration.default, 'allow');
  const gated = pack.rules.filter(rule => rule.when?.some(test => test.setting === setting));
  assert.deepEqual(gated.map(rule => rule.id).sort(), [...gatedRules].sort());
  for (const rule of gated) {
    assert.equal(rule.decision, 'ask', rule.id);
    assert.deepEqual(rule.when, [{setting, equals: 'ask'}], rule.id);
  }
  // Without the setting and its conditions, this is 0.2.24.
  const stripped = structuredClone(pack);
  delete stripped.settings[setting];
  for (const rule of stripped.rules) if (gatedRules.includes(rule.id)) delete rule.when;
  assert.deepEqual({...stripped, version: old.version}, old);
  // The MCP tool permission was already Allow; only the per-call review asked.
  assert.equal(pack.mcp_integrations.testrun.permissions.act, 'allow');
  assert.deepEqual(read('commands.json'), read('commands.json', previous));

  assert.equal(read('README.md').toString(), guide());
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  // The retained fixtures are 0.2.24's, less the rows that expected the review unconditionally.
  const retained = (await caseDocuments(previous)).flatMap(document => document.cases);
  const replaced = retained.filter(row => replacedCases.includes(row.name));
  assert.equal(replaced.length, replacedCases.length);
  for (const row of replaced) assert.equal(row.expected, 'ask', row.name);
  assert.deepEqual(files.slice(0, -1).flatMap(([, document]) => document.cases),
    retained.filter(row => !replacedCases.includes(row.name)));
  assert.deepEqual(files.at(-1)[1], programInputCases);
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
test('Shield admits the candidate and decides every fixture',
  {skip: !process.env.SHIELD_BINARY, concurrency: 3}, async t => {
  await shield(['validate', '--pack', path('pack.yml')]);
  await Promise.all((await caseFileNames(directory)).map(file => t.test(file, async () => {
    const report = await shield(['test-pack', '--pack', path('pack.yml'), '--cases', path(file)]);
    assert.equal(report.cases.length, json(file).cases.length, file);
  })));
});

test('program_input: ask decides every input case as 0.2.24 did',
  {skip: !process.env.SHIELD_BINARY}, async t => {
  const base = mkdtempSync(join(tmpdir(), 'testrun-program-input-'));
  t.after(() => rmSync(base, {recursive: true, force: true}));
  const cases = join(base, 'cases.json');
  // 0.2.24 has no settings, so its rows drop them and all expect the review.
  const asked = programInputCases.cases.filter(row => row.settings?.[setting] === 'ask')
    .map(({settings, ...row}) => row);
  assert.ok(asked.length > 0);
  writeFileSync(cases, JSON.stringify({...programInputCases, cases: asked}));
  await shield(['test-pack', '--pack', path('pack.yml', previous), '--cases', cases]);
});
