// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory, guide, hubToolPermissionsPack, previous, reportCaseFile, version} from '../../../src/packs/hub/build-tool-permissions.mjs';
import {groupHelpCommands, laterCommands, laterTools, namedCommands} from '../../../src/packs/hub/command-inventory.mjs';
import {traceCommands, traceTools} from '../../../src/packs/hub/build-agent-traces.mjs';
import {relayCommand} from '../../../src/packs/hub/build-auth-relay.mjs';
import {commands as reportCommands, tools as reportTools} from '../../../src/packs/hub/build-report-analysis.mjs';
import {helpCommands as turnCommands, tools as turnTools} from '../../../src/packs/hub/build-agent-turns.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = directory) => readFileSync(new URL(name, root));
const json = (name, root) => JSON.parse(read(name, root));
const capability = 'mcp-tool-permissions-v1';

// Hub's current MCP catalog, as its server lists it, and the agent_run_relay
// alias the pack still covers.
const current = ['agent_list', 'agent_message', 'agent_report', 'agent_run', 'agent_show', 'agent_start', 'agent_stop',
  'agent_terminal_read', 'agent_wait', 'config_check', 'config_check_compose', 'config_plan', 'config_schema',
  'docs_list', 'docs_read', 'docs_search', 'doctor', 'init', 'manager_blocker_list', 'manager_drain', 'manager_status',
  'manager_stop', 'mcp_app_create_preview', 'mcp_catalog_probe', 'mcp_catalog_show', 'operation_cancel',
  'operation_list', 'operation_show', 'plugin_binding_add', 'plugin_binding_add_preview', 'plugin_binding_list',
  'plugin_binding_remove', 'plugin_binding_remove_preview', 'plugin_check', 'plugin_check_preview',
  'plugin_context_show', 'plugin_disable', 'plugin_disable_preview', 'plugin_enable', 'plugin_enable_preview',
  'plugin_list', 'plugin_prepare', 'plugin_reset', 'plugin_reset_preview', 'plugin_show', 'plugin_workflow_abandon',
  'plugin_workflow_list', 'plugin_workflow_reconcile', 'plugin_workflow_resume', 'plugin_workflow_resume_preview',
  'plugin_workflow_run', 'plugin_workflow_run_preview', 'plugin_workflow_show', 'process_exec', 'process_forget',
  'process_gateway_disable', 'process_gateway_enable', 'process_gateway_status', 'process_list', 'process_logs',
  'process_pause', 'process_restart', 'process_resume', 'process_run', 'process_stats', 'process_stop', 'process_url',
  'proxy_connect', 'proxy_connector_revoke', 'proxy_deliveries', 'proxy_disconnect', 'proxy_endpoint_create',
  'proxy_endpoint_delete', 'proxy_endpoint_pause', 'proxy_endpoint_rename', 'proxy_endpoint_resume', 'proxy_login',
  'proxy_logout', 'proxy_projects', 'proxy_route_create', 'proxy_route_delete', 'proxy_route_update', 'proxy_status',
  'report_list', 'report_show', 'setup', 'setup_preview', 'status', 'task_check_add', 'task_check_add_preview',
  'task_check_remove', 'task_check_remove_preview', 'task_check_update', 'task_check_update_preview', 'task_export',
  'task_history', 'task_import', 'task_import_preview', 'task_note_add', 'task_note_add_preview', 'task_note_remove',
  'task_note_remove_preview', 'task_note_update', 'task_note_update_preview', 'task_show', 'task_step_add',
  'task_step_add_preview', 'task_step_list', 'task_step_next', 'task_step_remove', 'task_step_remove_preview',
  'task_step_update', 'task_step_update_preview', 'task_update', 'task_update_preview', 'workspace_attach',
  'workspace_create', 'workspace_data_reset', 'workspace_list', 'workspace_prepare', 'workspace_remove',
  'workspace_remove_preview', 'workspace_show'];
const retained = ['agent_run_relay'];
// The read-only report tools 0.1.28 decides by name.
const reports = ['report_list', 'report_show'];
const rules = pack => pack.rules.filter(rule => rule.conditions.domain === 'mcp');

test('the candidate allows every Hub tool in the agent-neutral form and keeps everything else', async () => {
  assert.equal(current.length, 123);
  const pack = json('pack.yml');
  const expected = json('pack.yml', previous);
  expected.version = version;
  expected.engines.shield = '>=0.82.0, <1.0.0';
  expected.capabilities = [...expected.capabilities, capability].sort();
  expected.rules.splice(expected.rules.findIndex(rule => rule.id === 'mcp-workspace_list') + 1, 0, {
    id: 'mcp-report_list', conditions: {domain: 'mcp', server: 'hub', tool: {one_of: reports}},
    decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
  });
  expected.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of.push(...reports);
  // The `hub report` CLI: reads and previews in every profile; `--yes` removal
  // allowed except in Strict, which asks.
  const hub = {one_of: ['hub', '/usr/bin/hub', '/usr/local/bin/hub', '/opt/homebrew/bin/hub', '~/.local/bin/hub',
    'hub.exe']};
  const leading = {flags: ['--json'], values: ['--project', '--config', '--agent-config'], interleaved: true};
  const everywhere = {loose: 'allow', recommended: 'allow', strict: 'allow'};
  const cli = (id, leaves, arguments_, decision, reason) => ({id, conditions: {domain: 'argv', executable: hub,
    arguments: arguments_({one_of: leaves}), cwd: {within: {root: 'write'}}}, decision, reason});
  expected.rules.splice(expected.rules.findIndex(rule => rule.id === 'workspace-data-reset-confirm') + 1, 0,
    cli('report-read', ['list', 'show'], leaf => ({kind: 'prefix', leading, values: ['report', leaf]}), everywhere,
      'List or show saved foreground agent reports.'),
    cli('report-remove-preview', ['delete', 'prune'], leaf => ({kind: 'prefix', leading, values: ['report', leaf]}),
      everywhere, 'Preview which saved agent reports Hub would delete.'),
    cli('report-remove-yes', ['delete', 'prune'], leaf => ({kind: 'options', leading, prefix: ['report', leaf],
      flags: ['--json', '--yes'], values: ['--project', '--config', '--agent-config'], operands: true,
      unknown_options: 'skip', require_any: ['--yes']}), {...everywhere, strict: 'ask'},
    'Delete saved foreground agent reports.'));
  expected.mcp_integrations.hub.permissions =
    Object.fromEntries([...current, ...retained].sort().map(tool => [tool, 'allow']));
  assert.deepEqual(pack, expected);
  assert.deepEqual(pack, await hubToolPermissionsPack());
  assert.equal(read('README.md').toString(), guide);
  const fixtures = await caseFileNames(previous);
  assert.equal(await reportCaseFile(), `cases-${fixtures.length + 1}.json`);
  assert.deepEqual(await caseFileNames(directory), [...fixtures, await reportCaseFile()]);
  for (const file of ['LICENSE', 'commands.json', ...fixtures])
    assert.deepEqual(read(file), read(file, previous), file);
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(path => path === `packs/canonic/hub/${version}/pack.yml`).length, 1);
});

test('every catalog tool is decided by name and the report fixtures allow each profile', async () => {
  const pack = json('pack.yml');
  const named = new Set(rules(pack).filter(rule => typeof rule.conditions.tool === 'string' || rule.conditions.tool.one_of)
    .flatMap(rule => rule.conditions.tool.one_of ?? [rule.conditions.tool]));
  assert.deepEqual([...named].sort(), [...current, ...retained].sort());
  const {cases} = json(await reportCaseFile());
  for (const tool of reports)
    for (const profile of ['loose', 'recommended', 'strict']) {
      const matching = cases.filter(row => row.input?.tool === tool && row.profile === profile);
      assert.ok(matching.length >= 2, `${tool} ${profile}`);
      assert.ok(matching.every(row => row.expected === 'allow'), `${tool} ${profile}`);
      assert.ok(matching.some(row => row.input.arguments.project), `${tool} ${profile} with project`);
    }
});

test('the report CLI fixtures cover reads, previews and --yes removal in each profile', async () => {
  const {cases} = json(await reportCaseFile());
  const cli = cases.filter(row => row.argv);
  for (const profile of ['loose', 'recommended', 'strict']) {
    const decide = leaf => cli.filter(row => row.profile === profile && row.argv[1] === 'report'
      && row.argv.includes(leaf));
    for (const leaf of ['list', 'show'])
      assert.ok(decide(leaf).length && decide(leaf).every(row => row.expected === 'allow'), `${leaf} ${profile}`);
    for (const leaf of ['delete', 'prune']) {
      const rows = decide(leaf);
      assert.ok(rows.some(row => !row.argv.includes('--yes') && row.expected === 'allow'), `${leaf} preview ${profile}`);
      assert.ok(rows.some(row => row.argv.includes('--yes')
        && row.expected === (profile === 'strict' ? 'ask' : 'allow')), `${leaf} --yes ${profile}`);
    }
  }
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
  // Historical policy remains frozen; compare the executable with the current
  // reviewed inventory, including the additions covered by the next candidate.
  const commands = [...namedCommands, ...groupHelpCommands, ...laterCommands, ['help'], ['lint'], relayCommand,
    ...['list', 'show', 'delete', 'prune', 'help', ...reportCommands].map(leaf => ['report', leaf]),
    ...traceCommands.map(leaf => ['trace', leaf]), ...turnCommands.map(leaf => ['agent', leaf])];
  assert.deepEqual(inventory().sort(), commands.map(words => words.join(' ')).sort());
});

test('installed Hub catalog agrees with the reviewed inventory when available', t => {
  const result = spawnSync(process.env.HUB_BINARY || 'hub', ['mcp', 'serve', '--check'], {encoding: 'utf8', timeout: 10000});
  if (result.error?.code === 'ENOENT' && !process.env.HUB_BINARY) {
    t.skip('Hub is not installed; set HUB_BINARY to validate an explicit build');
    return;
  }
  assert.equal(result.status, 0, result.stderr);
  // The pack allows the agent-run tool under its current name and the earlier
  // agent_run_relay, so a released Hub with either name agrees with it.
  const {tools} = JSON.parse(result.stdout);
  const agentRun = tools.includes('agent_run_relay') ? 'agent_run_relay' : 'agent_run';
  const catalog = current.filter(tool => tool !== 'agent_run').concat(agentRun, 'lint', ...traceTools, ...reportTools, ...turnTools, ...laterTools).sort();
  assert.deepEqual([...tools].sort(), catalog);
});

test('the source schema admits more than 64 tool permissions', () => {
  const validate = schemaValidator(schema);
  const pack = json('pack.yml');
  assert.equal(validate(pack), true, JSON.stringify(validate.errors));
  const missing = structuredClone(pack);
  missing.capabilities = missing.capabilities.filter(name => name !== capability);
  assert.equal(validate(missing), false);
});

test('Shield admits the candidate and keeps its Asks and strict refusals',
  {skip: !process.env.SHIELD_BINARY}, async t => {
    const pack = fileURLToPath(new URL('pack.yml', directory));
    const shield = (command, extra = []) => {
      const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', command, '--pack', pack, ...extra],
        {encoding: 'utf8', timeout: 120_000, maxBuffer: 8 * 1024 * 1024});
      assert.ifError(result.error);
      assert.equal(result.status, 0, result.stdout + result.stderr);
    };
    shield('validate');
    for (const file of await caseFileNames(directory))
      shield('test-pack', ['--cases', fileURLToPath(new URL(file, directory))]);

    // The connection names both agents, so the declarations reach Claude Code
    // and Codex, and the calls keep Shield's own decisions.
    const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
      agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
    const cases = [
      ['status', 'recommended', 'status', {}, 'allow'],
      ['report', 'loose', 'report_list', {}, 'allow'],
      ['report', 'strict', 'report_show', {id: '0123456789abcdef0123456789abcdef'}, 'allow'],
      ['unlisted', 'recommended', 'future_tool', {}, 'ask'],
      ['compose', 'loose', 'config_check_compose', {}, 'ask'],
      ['proxy', 'recommended', 'proxy_route_create', {}, 'ask'],
      ['exec', 'strict', 'process_exec', {}, 'ask'],
      ['remove', 'recommended', 'workspace_remove', {discard_changes: true}, 'allow'],
      ['remove', 'strict', 'workspace_remove', {discard_changes: true}, 'deny'],
    ].map(([name, profile, tool, args, expected]) => ({
      name: `${name}-${tool}-${profile}`, profile, expected, mcp: {hub: connection},
      input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}},
    }));
    const temporary = mkdtempSync(join(tmpdir(), 'hub-tool-permissions-'));
    t.after(() => rmSync(temporary, {recursive: true, force: true}));
    const path = join(temporary, 'cases.json');
    writeFileSync(path, JSON.stringify({schema_version: 1, cases}));
    shield('test-pack', ['--cases', path]);
  });
