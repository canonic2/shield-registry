// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, guide, hubLintPack, lintCaseFile, lintCases, previous, version} from '../../../src/packs/hub/build-lint.mjs';
import {groupHelpCommands, laterCommands, laterTools, namedCommands} from '../../../src/packs/hub/command-inventory.mjs';
import {relayCommand} from '../../../src/packs/hub/build-auth-relay.mjs';
import {commands as reportCommands, tools as reportTools} from '../../../src/packs/hub/build-report-analysis.mjs';
import {traceCommands, tracePreconditionId, traceRuleIds, traceTools} from '../../../src/packs/hub/build-agent-traces.mjs';
import {helpCommands as turnCommands, tools as turnTools} from '../../../src/packs/hub/build-agent-turns.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const added = ['lint', 'lint-help', 'lint-help-short', 'mcp-lint'];
const candidateRules = [...added, ...traceRuleIds];

test('Hub lint adds its rules and keeps the rest of 0.1.28', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await hubLintPack());
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.filter(rule => added.includes(rule.id)).map(rule => rule.id).sort(), [...added].sort());
  for (const rule of pack.rules.filter(rule => added.includes(rule.id)))
    assert.deepEqual(rule.decision, {loose: 'allow', recommended: 'allow', strict: 'allow'}, rule.id);
  const kept = structuredClone(pack);
  kept.version = old.version;
  const grammar = kept.rules.find(rule => rule.id === 'agent-start-files').requirements.argument_paths.grammar;
  assert.equal(grammar.unknown_options, 'skip');
  delete grammar.unknown_options;
  kept.rules = kept.rules.filter(rule => !candidateRules.includes(rule.id));
  kept.preconditions = kept.preconditions.filter(entry => entry.id !== tracePreconditionId);
  assert.deepEqual(kept.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of.splice(-3),
    ['lint', 'trace_list', 'trace_show']);
  assert.equal(kept.mcp_integrations.hub.permissions.lint, 'allow');
  delete kept.mcp_integrations.hub.permissions.lint;
  for (const tool of traceTools) delete kept.mcp_integrations.hub.permissions[tool];
  assert.deepEqual(kept, old);
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.deepEqual(await caseFileNames(directory), [...fixtures, await lintCaseFile()]);
  for (const file of ['LICENSE', ...fixtures]) assert.deepEqual(read(file), read(file, previous), file);
  const commands = json('commands.json');
  const previousCommands = json('commands.json', previous);
  const cliRules = pack.rules.filter(rule => candidateRules.includes(rule.id) && rule.conditions.domain === 'argv')
    .map(rule => rule.id);
  assert.deepEqual(commands, {...previousCommands,
    commands: previousCommands.commands.map(command => ({...command, rule_ids: [...command.rule_ids, ...cliRules]}))});
  assert.deepEqual(json(await lintCaseFile()), lintCases);
  const validate = schemaValidator(schema);
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/hub/${version}/pack.yml`).length, 1);
});

// The CLI leaves Hub's help lists, walked recursively.
function inventory(words = []) {
  const result = spawnSync(process.env.HUB_BINARY || 'hub', [...words, '--help'], {encoding: 'utf8', timeout: 120_000});
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  const section = result.stdout.match(/^Commands:\s*\n((?:  .+\n)+)/m)?.[1];
  if (!section) return [words.join(' ')];
  return section.trim().split('\n').map(line => line.trim().split(/\s+/)[0])
    .flatMap(name => name === 'help' ? [[...words, name].join(' ')] : inventory([...words, name]));
}

test('installed Hub CLI agrees with the reviewed command inventory when available', {skip: !process.env.HUB_BINARY}, () => {
  const commands = [...namedCommands, ...groupHelpCommands, ...laterCommands, ['help'], ['lint'], relayCommand,
    ...['list', 'show', 'delete', 'prune', 'help', ...reportCommands].map(leaf => ['report', leaf]),
    ...traceCommands.map(leaf => ['trace', leaf]), ...turnCommands.map(leaf => ['agent', leaf])].map(words => words.join(' '));
  const actual = inventory();
  assert.deepEqual(actual.sort(), commands.sort());
});

test('installed Hub catalog agrees with the pack when available', t => {
  const result = spawnSync(process.env.HUB_BINARY || 'hub', ['mcp', 'serve', '--check'], {encoding: 'utf8', timeout: 10_000});
  if (result.error?.code === 'ENOENT' && !process.env.HUB_BINARY) {
    t.skip('Hub is not installed; set HUB_BINARY to validate an explicit build');
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  const {tools} = JSON.parse(result.stdout);
  const named = [...Object.keys(json('pack.yml').mcp_integrations.hub.permissions), ...reportTools, ...turnTools, ...laterTools];
  // agent_run_relay is the earlier name of agent_run, lint arrived in 0.83.0,
  // the report analysis tools in 0.90.0, the agent turn tools in 0.92.0 and
  // process_recreate in 0.95.0.
  const optional = new Set(['agent_run', 'agent_run_relay', ...(!process.env.HUB_BINARY ? ['lint', ...traceTools, ...reportTools, ...turnTools, ...laterTools] : [])]);
  assert.deepEqual([...tools].sort(), named.filter(name => !optional.has(name) || tools.includes(name)).sort());
});

test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const pack = fileURLToPath(new URL('pack.yml', directory));
  for (const args of [['validate', '--pack', pack],
    ...(await caseFileNames(directory)).map(file => ['test-pack', '--pack', pack, '--cases', fileURLToPath(new URL(file, directory))])]) {
    const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', ...args],
      {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
    assert.ifError(result.error);
    const report = JSON.parse(result.stdout || '{}');
    assert.equal(result.status, 0,
      JSON.stringify(report.cases?.filter(row => !row.passed) ?? report) + result.stderr);
  }
});
