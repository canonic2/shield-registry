import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, commands, directory, guide, previous, replacedCases, reportAnalysisPack, tools, version}
  from '../../../src/packs/hub/build-report-analysis.mjs';
import {reportAnalysisCases} from '../../../src/packs/hub/report-analysis-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only adds the report analysis commands and tools to 0.2.0', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await reportAnalysisPack());
  const old = json('pack.yml', previous);
  const changed = field => pack[field].filter((entry, index) => {
    assert.equal(entry.id, old[field][index].id);
    return JSON.stringify(entry) !== JSON.stringify(old[field][index]);
  }).map(entry => entry.id);
  assert.equal(pack.rules.length, old.rules.length);
  assert.equal(pack.preconditions.length, old.preconditions.length);
  assert.deepEqual(changed('rules').sort(), ['mcp-report_list', 'mcp-unlisted', 'report-read']);
  assert.deepEqual(changed('preconditions'), ['cli-report-project-paths', 'mcp-report-project']);
  for (const [index, rule] of pack.rules.entries()) assert.equal(rule.decision, old.rules[index].decision, rule.id);
  const {permissions} = pack.mcp_integrations.hub;
  assert.deepEqual(Object.keys(permissions).filter(tool => !(tool in old.mcp_integrations.hub.permissions)).sort(), [...tools].sort());
  for (const tool of tools) assert.equal(permissions[tool], 'allow', tool);
  for (const command of commands) assert.ok(pack.rules.find(rule => rule.id === 'report-read').conditions.arguments.values[1].one_of.includes(command));

  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const retained = (await caseDocuments(previous)).flatMap(document => document.cases);
  assert.deepEqual(files.slice(0, -1).flatMap(([, document]) => document.cases),
    retained.filter(row => !replacedCases.includes(row.name)));
  assert.deepEqual(files.at(-1)[1], reportAnalysisCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/hub/${version}/pack.yml`).length, 1);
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
