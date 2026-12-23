import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {agentTurnPack, caseFiles, directory, guide, helpCommands, previous, tools, version}
  from '../../../src/packs/hub/build-agent-turns.mjs';
import {agentTurnCases} from '../../../src/packs/hub/agent-turn-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const path = (name, root = directory) => fileURLToPath(new URL(name, root));

test('the candidate only adds the agent turn commands and tools to 0.2.1', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await agentTurnPack());
  const old = json('pack.yml', previous);
  const oldRules = new Map(old.rules.map(rule => [rule.id, rule]));
  const added = pack.rules.filter(rule => !oldRules.has(rule.id));
  assert.deepEqual(added.map(rule => rule.id).sort(), ['agent-turn', 'mcp-agent_turn',
    ...helpCommands.flatMap(command => [`agent-${command}-help`, `agent-${command}-help-short`])].sort());
  for (const rule of added) assert.equal(rule.decision, 'allow', rule.id);
  const retained = pack.rules.filter(rule => oldRules.has(rule.id));
  assert.deepEqual(retained.map(rule => rule.id), old.rules.map(rule => rule.id));
  const changed = retained.filter(rule => JSON.stringify(rule) !== JSON.stringify(oldRules.get(rule.id)));
  assert.deepEqual(changed.map(rule => rule.id).sort(), ['agent-watch', 'mcp-unlisted']);
  for (const rule of changed) assert.equal(rule.decision, oldRules.get(rule.id).decision, rule.id);
  assert.deepEqual(pack.preconditions, old.preconditions);
  const {permissions} = pack.mcp_integrations.hub;
  assert.deepEqual(Object.keys(permissions).filter(tool => !(tool in old.mcp_integrations.hub.permissions)).sort(), [...tools].sort());
  for (const tool of tools) assert.equal(permissions[tool], 'allow', tool);

  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  assert.deepEqual(files.slice(0, -1).map(([, document]) => document), await caseDocuments(previous));
  assert.deepEqual(files.at(-1)[1], agentTurnCases);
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
