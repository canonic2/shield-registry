import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {batchRemovalPack, capability, caseFiles, commandIndex, directory, guide, newPreconditions, newRules, previous,
  replacedCases, version} from '../../../src/packs/gate/build-batch-removal.mjs';
import {batchRemovalCases} from '../../../src/packs/gate/batch-removal-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only covers the Gate 0.44.0 additions', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await batchRemovalPack());
  const old = json('pack.yml', previous);
  // Retained entries keep their order; new ones follow them.
  const changed = field => old[field].filter((entry, index) => {
    assert.equal(pack[field][index].id, entry.id);
    return JSON.stringify(entry) !== JSON.stringify(pack[field][index]);
  }).map(entry => entry.id).sort();
  assert.deepEqual(changed('rules'), ['mcp-unlisted', 'mcp-worktree_remove', 'mcp-worktree_remove-project']);
  assert.deepEqual(changed('preconditions'), ['gate-mcp-config-path', 'mcp-worktree_remove-destination',
    'mcp-worktree_remove-destination-explicit-project']);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id).sort(), [...newRules].sort());
  assert.deepEqual(pack.preconditions.slice(old.preconditions.length).map(entry => entry.id), newPreconditions);
  for (const [index, rule] of old.rules.entries()) assert.equal(pack.rules[index].decision, rule.decision, rule.id);
  assert.deepEqual(pack.capabilities, [...old.capabilities, capability]);
  const {cherry_pick: added, ...permissions} = pack.mcp_integrations.gate.permissions;
  assert.equal(added, 'allow');
  assert.deepEqual(permissions, old.mcp_integrations.gate.permissions);

  assert.equal(read('README.md').toString(), guide());
  assert.equal(read('commands.json').toString(), await commandIndex());
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  const retained = (await caseDocuments(previous)).flatMap(document => document.cases);
  assert.deepEqual(files.slice(0, -1).flatMap(([, document]) => document.cases),
    retained.filter(row => !replacedCases.includes(row.name)));
  assert.deepEqual(files.at(-1)[1], batchRemovalCases);
  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/gate/${version}/pack.yml`).length, 1);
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
