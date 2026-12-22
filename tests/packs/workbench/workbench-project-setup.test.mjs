import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedPreconditions, caseFiles, directory, guide, previous, projectSetupPack, tools, version}
  from '../../../src/packs/workbench/build-project-setup.mjs';
import {projectSetupCases} from '../../../src/packs/workbench/project-setup-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only adds the setup, runtime and project tool coverage to 0.5.0', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await projectSetupPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.preconditions.slice(0, old.preconditions.length), old.preconditions);
  assert.deepEqual(pack.preconditions.slice(old.preconditions.length).map(check => check.id), addedPreconditions);

  const added = Object.keys(tools).map(tool => `mcp-${tool}`);
  const kept = pack.rules.filter(rule => !added.includes(rule.id));
  assert.equal(pack.rules.length, old.rules.length + added.length);
  for (const [index, rule] of kept.entries()) {
    if (rule.id !== 'mcp-unlisted') assert.deepEqual(rule, old.rules[index], rule.id);
  }
  // Every named tool has its own rule and a native permission.
  const named = pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of;
  const {permissions} = pack.mcp_integrations.workbench;
  assert.deepEqual([...named].sort(), Object.keys(permissions));
  for (const tool of named) {
    assert.ok(pack.rules.some(rule => rule.id.startsWith('mcp-') && rule.conditions.tool === tool), tool);
    assert.equal(permissions[tool], 'allow', tool);
  }

  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  assert.deepEqual(files.slice(0, -1).map(([, document]) => document), await caseDocuments(previous));
  assert.deepEqual(files.at(-1)[1], projectSetupCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/workbench/${version}/pack.yml`).length, 1);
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
