// Reviewed Hub CLI and MCP surface of Hub 0.75.0 with the agent milestone feed
// (`agent watch`, `agent wait`, `agent_wait`): src/interface/cli.rs, the
// task, agent, plugin and integration argument types, and the tools of
// src/interface/mcp/catalog.rs (`hub mcp serve --check`). Hub succeeds Box;
// canonic/box keeps covering the box executable.
// Expected decisions live independently in hub-cases.mjs.
//
// Ordinary Hub use is allowed, so workspace agents can orchestrate other agents
// without a person present: Hub validates its own arguments and asks its user
// before the effects it confirms itself, and Shield does not ask again for those.
// Recommended also allows arbitrary programs in a workspace and prompts to
// running agents. Every profile reviews self-confirmed or irreversible
// deletion, credential and secret routing, hosted proxy changes, named input
// files in credential or agent-settings locations, and a task export written
// outside the writable roots. Strict reviews changes and arbitrary programs.
import {executableForms, homeInstallPattern, toolPack} from '../shared/tool-pack.mjs';
import {addPreviewTools} from '../shared/dry-run-tools.mjs';
import {addHelpRules} from '../shared/help-rules.mjs';

export const version = '0.1.20';
export const engine = '>=0.60.0, <1.0.0';
export const windowsCommand = 'hub.exe';

const profiles = (loose, recommended = loose, strict = recommended) => ({loose, recommended, strict});
export const decisions = {
  inspect: profiles('allow'),
  routine: profiles('allow', 'allow', 'ask'),
  // Arbitrary workspace programs and prompts to running agents. Recommended
  // allows them so delegated agents run unattended; Strict keeps the review.
  execute: profiles('allow', 'allow', 'ask'),
  agentStart: profiles('allow'),
  // Raw `--` command forms match through risk tokens, which Shield never lets allow.
  shortcut: profiles('ask'),
  destroy: profiles('ask', 'ask', 'deny'),
  confirmedDisposal: profiles('allow', 'allow', 'deny'),
  folder: profiles('ask'),
  confirmation: profiles('ask'),
  // Unknown tool names may be newer operations, and unparsed command lines
  // include `hub -w WORKSPACE -- COMMAND`.
  unlisted: profiles('allow', 'ask', 'ask'),
};

const workspace = ['--workspace', '-w'];
const globals = ['--config', '--agent-config'];
const defaultController = {one_of: ['https://app.canonic.sh', 'https://app.canonic.sh/']};
const proxyReads = {
  projects: [],
  status: ['--remote-project'],
  deliveries: ['--remote-project', '--query'],
};
const inspectProxy = 'Read hosted proxy state from the default Canonic controller.';
const reviewController = 'Review an authenticated request to a caller-selected controller.';
const composeAssessment = 'Probe Docker using the selected workspace recipe and check the incoming Compose model and volumes.';
const nonemptyText = {text: {not: {exact: ''}}};
const mutation = {flags: ['--dry-run'], values: [...workspace, '--if-revision', '--request-id', '--preview-digest',
  '--inspect', '--offset', ...globals]};
const initial = ['--goal', '--description', '--priority', '--labels', '--check', '--goal-file', '--description-file'];
const appValues = [...globals, '--claude-bin', '--server-key', '--agent', '--app-id', '--client-id', '--name', '--preset'];
const appFlags = ['--app-only', '--no-browser', '--details'];
const catalogSelection = [...globals, '--project', '--scope', '--agent'];
const catalogValues = [...catalogSelection, '--from'];
const approvedPath = root => ({within: {root}, exclude: ['.shield', '.git', '.aws', '.ssh', '.env', '.mcp.json', '.codex', '.claude']
  .map(path => ({root: 'project', path}))});
// Complete option sets, so a file check parses every spelling of the command.
// Retired options stay for older installed Hubs; see the guide's ledger.
const grammars = {
  taskUpdate: {flags: [...mutation.flags, '--clear-goal'], values: [...mutation.values, '--goal', '--goal-file',
    '--description', '--description-file', '--priority', '--labels', '--work-status', '--reason', '--result']},
  taskImport: {flags: mutation.flags, values: [...mutation.values, '--file', '--mode']},
  step: {flags: [...mutation.flags, '--top-level'], operands: true, values: [...mutation.values, '--title', '--description',
    '--description-file', '--status', '--parent', '--depends-on', '--result', '--reason', '--before', '--after', '--position', '--fields-json']},
  create: {flags: ['--no-wait', '--no-copy', '--no-fetch', '--shell'], operands: true, values: [...initial, '--path', '--branch',
    '--existing-branch', '--from', '--source', '--copy-source', '--repo-from', '--request-id', '--provider', ...globals]},
  attach: {flags: ['--no-wait'], operands: true, values: [...initial, '--request-id', '--provider', ...globals]},
  agentStart: {flags: [], operands: true, values: [...workspace, '--prompt', '--prompt-file', '--model', '--shield-mode',
    '--host', '--request-id', ...globals]},
  agentMessage: {flags: [], operands: true, values: [...workspace, '--prompt', '--prompt-file', '--if-operation-sequence', '--request-id', ...globals]},
  taskExport: {flags: ['--overwrite'], values: [...workspace, '--format', '--output', '--cursor', '--limit', ...globals]},
};
// A named input file is read into Hub state. Files in version control, Shield
// state, credentials or agent settings, or outside the approved roots, ask.
// `prefixes` are the options whose names begin a checked option's name.
const files = (options, prefixes, grammar, category = 'routine') => ({
  id: 'files', any: options, values: [...options, ...prefixes], category, unmet: 'folder', grammar,
  reason: 'Read text from a named file.', paths: Object.fromEntries(options.map(name => [name, 'read']))});
// `task export --output` writes, and with --overwrite replaces, the named file.
// Inside the writable roots it stays inspection; elsewhere it asks like a
// named input file.
const output = {
  id: 'output', any: ['--output'], values: ['--output'], category: 'inspect', unmet: 'folder',
  grammar: grammars.taskExport, reason: 'Write the task export to a named file.', paths: {'--output': 'write'}};
const words = (rows, category, reason) => rows.map(row => [row.split(' '), category, reason]);

export const hub = {
  name: 'hub', title: 'Hub', version, engine,
  description: 'Hub workspaces, tasks, processes, agents, configuration and hosted proxies, with review for arbitrary commands, agent prompts, self-confirmed deletion, credential files and public route changes.',
  leading: {flags: ['--json'], values: ['--project']},
  shortOptions: {flags: [], values: ['-w']},
  homeInstall: '.local/bin',
  profileDecisions: decisions,
  activeProjectAdjustments: true,
  commands: [
    ...words(['status', 'workspace list', 'workspace show', 'operation show', 'operation list',
      'manager status', 'manager blocker list', 'process list', 'process url',
      'process logs', 'process stats', 'process gateway status', 'task show', 'task history', 'task step list', 'task step next',
      'agent list', 'agent show', 'agent watch', 'agent wait', 'config plan', 'config schema', 'docs list', 'docs search', 'docs read',
      'plugin list', 'plugin show', 'plugin binding list', 'plugin context show', 'plugin prepare', 'plugin workflow list', 'plugin workflow show',
      'mcp auth list', 'mcp auth show', 'mcp auth manager status', 'mcp serve'],
    'inspect', 'Inspect Hub state, configuration or documentation.'),
    [['config', 'check'], 'inspect', 'Validate Hub configuration.', [
      {id: 'lenient', any: ['--lenient'], flags: ['--lenient'], values: [...globals, '--set-env'], category: 'confirmation', reason: 'Launch the host Docker CLI to resolve Compose.'}]],
    [['process', 'run'], 'routine', 'Start configured Hub targets.', [
      {id: 'private', any: ['--show-private'], flags: ['--show-private', '--detach'], values: [...globals, ...workspace, '--request-id', '--set-env'], category: 'confirmation', reason: 'Show unredacted captured output in the caller response.'}]],
    [['process', 'forget'], 'inspect', 'Preview the recorded leftovers of a blocked execution.', [
      {id: 'confirm', any: ['--confirm'], values: [...globals, '--confirm'], category: 'confirmation', reason: 'Accept operator responsibility for leftover resources and release Hub references.'}]],
    [['doctor'], 'inspect', 'Inspect Hub prerequisites, project and manager state.', [
      {id: 'execution', any: ['--execution'], values: ['--execution'], category: 'routine', reason: composeAssessment}]],
    ...words(['init', 'setup', 'mcp setup', 'mcp auth logout', 'mcp auth headers',
      'mcp auth manager stop', 'mcp auth manager drain', 'manager stop', 'manager drain', 'operation cancel',
      'workspace prepare', 'process restart', 'process pause', 'process resume', 'process stop', 'process gateway enable', 'process gateway disable', 'agent stop', 'agent report',
      'task step remove', 'task check add', 'task check update', 'task check remove', 'task note add', 'task note update',
      'task note remove', 'plugin enable', 'plugin disable', 'plugin reset', 'plugin binding add', 'plugin binding remove',
      'plugin workflow reconcile', 'plugin workflow abandon', 'plugin check'],
    'routine', 'Change Hub configuration, tasks, processes or plugins; Hub confirms reviewed effects itself.'),
    ...Object.keys(proxyReads).map(verb => [['proxy', verb], 'inspect', inspectProxy]),
    ...words(['proxy login', 'proxy logout'], 'confirmation', 'Acquire or revoke a controller login.'),
    ...words(['proxy endpoint', 'proxy endpoint create', 'proxy endpoint rename', 'proxy endpoint pause',
      'proxy endpoint resume', 'proxy endpoint delete'], 'confirmation', 'Change a hosted endpoint and its public routes.'),
    ...words(['proxy route', 'proxy route create', 'proxy route update', 'proxy route delete'],
      'confirmation', 'Change the assignment or availability of a public route.'),
    [['proxy', 'connect'], 'confirmation', 'Enroll an outbound connector for a local workspace.'],
    [['proxy', 'revoke'], 'confirmation', 'Revoke a hosted connector grant.'],
    [['proxy'], 'confirmation', 'Review controller login, custom trust, connector enrollment and hosted proxy changes.'],
    [['mcp', 'workspace-headers'], 'routine', 'Verify the current checkout and start the same-user MCP passthrough when needed.'],
    [['mcp', 'workspace-launch'], 'execute', 'Launch a stdio MCP server with workspace ports and a supplied executable.'],
    [['mcp', 'add'], 'confirmation', 'Capture and publish a workspace MCP server, optionally starting its target now or on future calls.'],
    [['mcp', 'catalog'], 'routine', 'Record tool discovery evidence with an earlier Hub CLI.'],
    [['mcp', 'catalog', 'show'], 'inspect', 'Inspect recorded tool names without contacting the server.'],
    [['mcp', 'catalog', 'probe'], 'routine', 'After Hub confirms, start a configured stdio server or contact a configured HTTP endpoint and record its tool catalog.'],
    [['mcp', 'catalog', 'import'], 'routine', 'Record a complete saved catalog for later Hub review.'],
    [['mcp', 'auth', 'setup'], 'routine', 'Configure Hub-managed MCP credentials after a terminal review.', [
      {id: 'confirm', any: ['--yes'], forbid: ['--dry-run'], values: [...globals, '--name', '--agent', '--scope'],
        flags: ['--remove'], category: 'confirmation', reason: 'Change MCP credential routing without Hub’s terminal confirmation.'}]],
    [['mcp', 'app', 'create'], 'routine', 'Provision an MCP app after a terminal review.', [
      {id: 'preview', any: ['--dry-run'], values: appValues, flags: appFlags,
        category: 'inspect', reason: 'Prepare a Slack app review without contacting Slack, starting a native client or writing files.'},
      {id: 'client-executable', any: ['--claude-bin'], forbid: ['--dry-run'], values: appValues,
        flags: appFlags, category: 'execute', reason: 'Run the supplied native client executable before app confirmation.'}]],
    [['task', 'export'], 'inspect', 'Export one task revision.', [output]],
    [['task', 'update'], 'routine', 'Change the task.', [files(['--goal-file', '--description-file'], ['--goal', '--description'], grammars.taskUpdate)]],
    [['task', 'import'], 'routine', 'Apply task changes from a file.', [files(['--file'], [], grammars.taskImport)]],
    ...['add', 'update'].map(verb => [['task', 'step', verb], 'routine', 'Edit task steps.',
      [files(['--description-file'], ['--description'], grammars.step)]]),
    [['workspace', 'create'], 'routine', 'Create a workspace with its checkout, task and data.', [
      {id: 'shell', any: ['--shell'], category: 'execute', reason: 'Open a terminal in the new workspace.'},
      files(['--goal-file', '--description-file'], ['--goal', '--description'], grammars.create)]],
    [['workspace', 'attach'], 'routine', 'Register an existing directory as a workspace.', [
      files(['--goal-file', '--description-file'], ['--goal', '--description'], grammars.attach)]],
    // Hub's terminal confirmation is the deletion boundary; a --confirm digest
    // supplied by the caller skips it, and discarding changes or forgetting the
    // record cannot be undone.
    [['workspace', 'remove'], 'routine', 'Remove a workspace after Hub\'s own confirmation.', [
      {id: 'confirm', any: ['--confirm'], values: ['--confirm'], category: 'destroy', reason: 'Delete workspace resources without Hub\'s confirmation.'},
      {id: 'discard', any: ['--discard-changes'], category: 'destroy', reason: 'Permanently discard uncommitted checkout files.'},
      {id: 'forget', any: ['--forget'], category: 'destroy', reason: 'Delete the removed-workspace record and its task.'}]],
    [['workspace', 'data-reset'], 'inspect', 'Print the workspace\'s owned data inventory.', [
      {id: 'confirm', any: ['--confirm'], values: ['--confirm'], category: 'destroy', reason: 'Delete the workspace\'s data and volumes.'}]],
    // Arbitrary programs and other agents are not judged by this pack's rules.
    ...words(['process exec', 'process shell', 'plugin launch', 'plugin workflow run', 'plugin workflow resume'],
      'execute', 'Run an arbitrary program or external workflow, which other command policy does not see.'),
    [['shell'], 'execute', 'Open a workspace shell.', [
      {id: 'secret-profile', any: ['--secrets'], values: ['--secrets'], category: 'confirmation', reason: 'Supply a configured set of credentials to a shell and its descendants.'}]],
    [['config', 'secrets-sync'], 'confirmation', 'Write or refresh a declared secret file in a checkout.'],
    ...['secret', 'secrets'].map(noun => [[noun, 'approve'], 'confirmation', 'Review a host process secret grant.', [
      {id: 'preview', any: ['--dry-run'], values: [...globals, '--doppler-cli', '--doppler-scope', '--keychain-entry'],
        category: 'inspect', reason: 'Inspect a suggested process secret grant without reading credentials or saving approval.'}]]),
    [['hook-child'], 'confirmation', 'Directly invoke the private command-hook worker with a launch plan on stdin.'],
    [['agent-terminal-owner'], 'confirmation', 'Directly invoke the private agent terminal worker, which starts an agent from a launch request on stdin.'],
    [['--'], 'shortcut', 'Run a command on a terminal in the current workspace.'],
    [['agent', 'start'], 'agentStart', 'Start an agent in the workspace checkout.', [
      files(['--prompt-file'], ['--prompt'], grammars.agentStart, 'agentStart')]],
    [['agent', 'attach'], 'confirmation', 'Take interactive control of an agent terminal or resume MCP output after a private attachment.'],
    [['agent', 'message'], 'execute', 'Send an agent a prompt that starts or steers its work.', [
      files(['--prompt-file'], ['--prompt'], grammars.agentMessage, 'execute')]],
  ],
  risks: [['create-command', ['workspace', 'create'], ['--'], 'shortcut', 'Run a command in the new workspace.']],
  extraCapabilities: ['argument-paths-v1', 'field-paths-v1', 'preconditions-v1', 'requirements-v1'],
  mcpTools: Object.fromEntries([
    ...['workspace_list', 'workspace_show', 'status', 'operation_show', 'operation_list', 'process_list', 'process_logs', 'process_stats', 'process_url', 'process_gateway_status',
      'manager_status', 'manager_blocker_list', 'config_plan', 'config_schema', 'task_show', 'task_history', 'task_export',
      'task_step_list', 'task_step_next', 'agent_list', 'agent_show', 'plugin_list', 'plugin_show', 'plugin_context_show',
      'plugin_prepare', 'plugin_binding_list', 'plugin_workflow_list', 'plugin_workflow_show', 'docs_list', 'docs_search', 'docs_read']
      .map(name => [name, ['inspect', 'Inspect Hub state, configuration or documentation.']]),
    ['doctor', ['inspect', 'Inspect Hub prerequisites, project and manager state.', [
      {id: 'execution', fields: {'/execution': nonemptyText}, category: 'routine', reason: composeAssessment}]]],
    ['agent_terminal_read', ['inspect', 'Read bounded terminal output owned by this Hub connection.']],
    ['agent_wait', ['inspect', 'Wait for an agent milestone; following never answers a prompt or writes to the terminal.']],
    ['mcp_catalog_show', ['inspect', 'Read recorded tool names without connecting to the server.']],
    ['mcp_catalog_probe', ['routine', 'After Hub asks the host user to confirm, start a configured stdio server or contact a configured HTTP endpoint and record its tool catalog.']],
    ['mcp_app_create_preview', ['inspect', 'Prepare a Slack app review and return the command for terminal approval and hidden input.']],
    ['config_check', ['inspect', 'Validate Hub configuration.', [
      {id:'lenient', fields:{'/lenient':{exact:true}}, category:'confirmation', reason:'Review the older lenient Compose check when it is exposed by the server.'}]]],
    ['config_check_compose', ['confirmation', 'Launch the host Docker CLI to resolve Compose.']],
    ['process_run', ['routine', 'Start configured Hub targets.', [
      {id:'private', fields:{'/show_private':{exact:true}}, category:'confirmation', reason:'Show unredacted captured output in the caller response.'}]]],
    ['process_forget', ['routine', 'Review a blocked execution and release its references after Hub asks the host user to confirm.']],
    ...Object.keys(proxyReads).map(verb => [`proxy_${verb}`, ['inspect', inspectProxy, [
      {id: 'controller', fields: {'/controller': {text: {not: defaultController}}},
        category: 'confirmation', reason: reviewController},
      {id: 'controller-ca', fields: {'/controller_ca': {text: {regex:'.*'}}}, category: 'confirmation', reason: reviewController},
    ]]]),
    ...['init', 'setup', 'workspace_create', 'workspace_attach', 'workspace_prepare', 'workspace_data_reset',
      'task_update', 'task_import', 'task_step_add', 'task_step_update', 'task_step_remove', 'task_check_add',
      'task_check_update', 'task_check_remove', 'task_note_add', 'task_note_update', 'task_note_remove',
      'process_restart', 'process_pause', 'process_resume', 'process_stop', 'process_gateway_enable', 'process_gateway_disable', 'agent_stop', 'agent_report', 'plugin_enable', 'plugin_disable',
      'plugin_reset', 'plugin_binding_add', 'plugin_binding_remove', 'plugin_workflow_reconcile', 'plugin_workflow_abandon',
      'plugin_check', 'manager_stop', 'manager_drain', 'operation_cancel']
      .map(name => [name, ['routine', 'Change Hub configuration, tasks, processes or plugins; Hub asks the host user before confirmed effects.']]),
    // The tool signs nothing in: it returns the terminal command the user runs.
    ['proxy_login', ['inspect', 'Return the terminal command for the user to sign in to the controller.']],
    ['proxy_route_update', ['confirmation', 'Change the connector assignment or availability of a public route.']],
    ...['proxy_logout', 'proxy_endpoint_create', 'proxy_endpoint_rename', 'proxy_endpoint_pause',
      'proxy_endpoint_resume', 'proxy_endpoint_delete', 'proxy_route_create', 'proxy_route_delete',
      'proxy_connector_revoke', 'proxy_connect', 'proxy_disconnect']
      .map(name => [name, ['confirmation', 'Review hosted proxy configuration, credential or connector lifecycle changes.']]),
    ['workspace_remove', ['routine', 'Remove a workspace. Hub confirms disposal of resources or history.', [
      {id: 'discard', fields: {'/discard_changes': {exact: true}}, category: 'confirmedDisposal', reason: 'Discard uncommitted checkout files after Hub confirms the inventory.'},
      {id: 'forget', fields: {'/forget': {exact: true}}, category: 'confirmedDisposal', reason: 'Delete the removed-workspace record and its task after Hub confirms disposal.'}]]],
    ...['plugin_workflow_run', 'plugin_workflow_resume'].map(name => [name,
      ['routine', 'Run an external workflow after Hub shows its program and arguments and asks the user to confirm.', [
        {id:'legacy-preview', fields:{'/dry_run':{exact:true}}, category:'execute', reason:'Retain the reviewed decision for older workflow preview arguments.'},
      ]]]),
    ['agent_start', ['agentStart', 'Start an agent in the workspace checkout.']],
    ...['process_exec', 'agent_message']
      .map(name => [name, ['execute', 'Run an arbitrary program, external workflow or agent prompt, which other command policy does not see.']]),
  ]),
};

export function hubPack() {
  const pack = addHelpRules(toolPack(hub), {one_of: executableForms(hub.name)}, hub.leading.flags);
  for (const rule of pack.rules) {
    const executable = rule.conditions.executable;
    if (executable?.one_of?.includes(hub.name)) {
      rule.conditions.executable = {one_of: [...executable.one_of, `~/${hub.homeInstall}/${hub.name}`, windowsCommand]};
    }
  }
  addPreviewTools(pack, 'hub');
  addPersonalConfigurationReview(pack);
  const app = pack.rules.find(rule => rule.id === 'mcp-app-create');
  const {require_any: _required, ...appGrammar} = pack.rules
    .find(rule => rule.id === 'mcp-app-create-preview').conditions.arguments;
  // Preview and provisioning must be disjoint: at the same specificity a
  // Strict provisioning Ask would otherwise also apply to read-only preview.
  app.conditions.arguments = {...appGrammar, forbid: ['--dry-run'],
    values: appGrammar.values.filter(name => name !== '--claude-bin'),
    optional_values: ['--claude-bin']};
  // CLI `hub mcp setup` owns the rule IDs mcp-setup*; give the MCP setup tool
  // its own prefix.
  for (const row of pack.rules) if (row.conditions.domain === 'mcp' && row.conditions.tool === 'setup')
    row.id = row.id.replace(/^mcp-setup/, 'mcp-tool-setup');
  // Accept the other global options wherever command rules accept --project.
  // Risk-token forms enumerate their spellings and stay at --json/--project,
  // so `hub --config FILE -- COMMAND` reaches the unlisted review.
  for (const row of pack.rules) {
    // User-scope auth setup can write from any directory. The confirmation
    // rule only asks, so the current directory cannot weaken it.
    // An explicit project can select a checkout from another directory.
    // The hook worker accepts a host launch request independently of cwd.
    if (['mcp-auth-setup-confirm', 'shell-secret-profile', 'config-secrets-sync', 'hook-child', 'agent-terminal-owner', 'agent-attach',
      'config-check-lenient', 'process-run-private', 'process-forget-confirm', 'mcp-add'].includes(row.id))
      delete row.conditions.cwd;
    if (row.conditions.domain === 'argv' && (row.id === 'proxy' || row.id.startsWith('proxy-'))) {
      // Controller operations also work outside Hub projects. Keep the review
      // rule in force there, and allow only parsed reads using default trust.
      delete row.conditions.cwd;
      const verb = row.id.slice('proxy-'.length);
      if (Object.hasOwn(proxyReads, verb)) {
        const {leading, values: prefix} = row.conditions.arguments;
        row.conditions.arguments = {kind: 'options', leading, prefix, flags: ['--json'],
          values: ['--project', ...globals, ...proxyReads[verb],
            {name: '--controller', match: defaultController, repeat: 'forbid'}, '--controller-ca'],
          forbid: ['--controller-ca'], operands: false};
      }
    }
    const leading = row.conditions.arguments?.leading;
    if (leading) {
      const values = [...new Set([...leading.values, ...globals])];
      // Catalog scope is inherited by its subcommands, so Clap also accepts
      // it between `catalog` and its verb.
      if (row.id === 'mcp-catalog-import-personal-write') {
        values.push(row.conditions.arguments.values.find(option => option.name === '--scope'));
      } else if (row.id.startsWith('mcp-catalog-') && row.id !== 'mcp-catalog-personal-write') {
        values.push('--scope');
      }
      row.conditions.arguments.leading = {...leading, values};
    }
    const grammar = row.requirements?.argument_paths?.grammar;
    if (grammar?.leading) grammar.leading.values = [...new Set([...grammar.leading.values, ...globals])];
  }
  const fields = pack.mcp_integrations.hub.fields;
  fields['/command'].text.regex = homeInstallPattern(hub.name, hub.homeInstall,
    [...executableForms(hub.name), windowsCommand]);
  delete fields['/args/0'];
  delete fields['/args/1'];
  fields['/args'] = {exact: ['mcp', 'serve']};
  pack.preconditions = [
    ...recipePathChecks(pack),
    ...['mcp-catalog', 'mcp-catalog-import'].map(id => catalogPathCheck(pack, id)),
    ...catalogProbePathChecks(pack),
  ];
  separateCatalogInspection(pack);
  separateSecretApproval(pack);
  // Shield's compiled precondition filter compares literal executable names
  // before tilde expansion. Keep this broader path pattern on checks only.
  const pathCheckExecutable = {regex: String.raw`^(?:hub|hub\.exe|/(?:usr/(?:local/)?bin|opt/homebrew/bin|(?:[^/]+/)*\.local/bin)/hub)$`};
  for (const check of pack.preconditions) {
    if (check.conditions.domain === 'argv') {
      check.conditions = {...check.conditions, executable: pathCheckExecutable};
    }
  }
  return pack;
}

function separateSecretApproval(pack) {
  const path = approvedPath('read');
  for (const noun of ['secret', 'secrets']) {
    const approval = pack.rules.find(rule => rule.id === `${noun}-approve`);
    const preview = pack.rules.find(rule => rule.id === `${noun}-approve-preview`);
    const {require_any: _required, ...grammar} = preview.conditions.arguments;
    approval.conditions.arguments = {...grammar, forbid: ['--dry-run']};
    delete approval.conditions.cwd;
    pack.preconditions.push({id: `cli-${noun}-approval-preview-paths`, conditions: preview.conditions,
      requires_any: [{argument_paths: {grammar: preview.conditions.arguments, options: {'--project': {path}, '--config': {path}}}}],
      on_unmet: {decision: 'ask', message: 'Select a project and recipe in approved read roots, away from protected paths.'},
      reason: 'Preview a suggestion from the selected project recipe.'});
  }
}

function separateCatalogInspection(pack) {
  // A legacy server ID may equal a current verb. The old form with --from
  // mutates catalog evidence, while a current show never accepts --from.
  for (const [id, values, selection] of [
    ['mcp-catalog', catalogValues, {require_all: ['--from']}],
    ['mcp-catalog-show', [...catalogValues, '--cursor', '--limit'], {forbid: ['--from']}],
  ]) {
    const rule = pack.rules.find(row => row.id === id);
    const {leading, values: prefix} = rule.conditions.arguments;
    rule.conditions.arguments = {kind: 'options', leading, prefix, flags: ['--json'], values,
      operands: true, unknown_options: 'skip', ...selection};
  }
}

function addPersonalConfigurationReview(pack) {
  const setupValues = [...globals, '--project', '--agent', '--scope'];
  const setupFlags = ['--json', '--yes', '--dry-run', '--details', '--remove'];
  for (const [id, flags, values, optional_values, unattended] of [
    ['setup', [...setupFlags, '--adopt', '--repair-hooks'], [...setupValues, '--server'], [], true],
    ['mcp-setup', [...setupFlags, '--reset-tool-permissions'], setupValues, ['--approve-tool'], true],
    ['mcp-catalog', ['--json'], catalogValues, [], false],
    ['mcp-catalog-import', ['--json'], catalogValues, [], false],
  ]) {
    const userScope = {name: '--scope', match: {exact: 'user'}, repeat: id === 'mcp-catalog-import' ? 'last' : 'forbid'};
    const {executable, arguments: {leading, values: prefix}} = pack.rules.find(rule => rule.id === id).conditions;
    pack.rules.push({id: `${id}-personal-write`,
      conditions: {domain: 'argv', executable, arguments: {kind: 'options', leading, prefix, flags,
        values: values.map(name => name === '--scope' ? userScope : name), optional_values,
        operands: true, unknown_options: 'skip',
        ...(unattended ? {require_all: ['--scope', '--yes'], forbid: ['--dry-run']} : {require_all: ['--scope', '--from']})}},
      decision: decisions.confirmation,
      reason: 'Review an unattended write to this user’s personal Hub or agent configuration.'});
    if (id === 'setup') {
      pack.rules.push({id: 'setup-approved-workspaces',
        conditions: {domain: 'argv', executable, arguments: {kind: 'options', leading, prefix, flags, values,
          operands: true, unknown_options: 'skip', require_all: ['--yes'], forbid: ['--dry-run', '--remove', '--server']}},
        decision: decisions.confirmation,
        reason: 'Full unattended setup can authorize agent integrations and hooks in future managed workspaces.'});
    }
  }
}

function catalogPathCheck(pack, id) {
  const {executable, arguments: {leading, values: prefix}} = pack.rules.find(rule => rule.id === id).conditions;
  const grammar = {kind: 'options', leading, prefix, flags: ['--json'], values: catalogValues,
    operands: true, unknown_options: 'skip', require_all: ['--from']};
  const options = {'--from': {path: approvedPath('read')}, '--agent-config': {path: approvedPath('read')},
    '--project': {path: approvedPath('write')}};
  return {id: `cli-${id}-paths`,
    conditions: {domain: 'argv', executable, arguments: grammar},
    requires_any: [
      {cwd: {within: {root: 'write'}}, argument_paths: {grammar, options}},
      {argument_paths: {grammar: {...grammar, require_all: ['--from', '--project']}, options}},
    ],
    on_unmet: {decision: 'ask', message: 'Select a catalog in approved read roots and a project in approved write roots.'},
    reason: 'Read the named catalog and record its reviewed input in the selected project.'};
}

function catalogProbePathChecks(pack) {
  const {executable, arguments: {leading, values: prefix}} =
    pack.rules.find(rule => rule.id === 'mcp-catalog-probe').conditions;
  const path = approvedPath('read');
  const grammar = {kind: 'options', leading, prefix, flags: ['--json'],
    values: catalogSelection, operands: true, unknown_options: 'skip'};
  const reason = 'Read the selected project or configuration marker before Hub presents its catalog discovery review.';
  const on_unmet = {decision: 'ask', message: 'Select a project and agent configuration marker inside approved read roots, away from protected paths.'};
  return [
    {
      id: 'cli-mcp-catalog-probe-paths',
      conditions: {domain: 'argv', executable, arguments: {...grammar, require_any: ['--agent-config', '--project']}},
      requires_any: [{argument_paths: {grammar, options: {'--agent-config': {path}, '--project': {path}}}}],
      on_unmet, reason,
    },
    ...['project', 'agent_config'].map(field => ({
      id: `mcp-catalog-probe-${field.replace('_', '-')}`,
      conditions: {domain: 'mcp', server: 'hub', tool: 'mcp_catalog_probe', fields: {[`/${field}`]: nonemptyText}},
      requires_any: [{field_paths: {[`/${field}`]: {absolute: true, path}}}],
      on_unmet, reason,
    })),
  ];
}

// An explicit recipe is read from the host. CLI paths resolve from
// the caller's cwd, while relative MCP paths resolve from the selected checkout.
function recipePathChecks(pack) {
  const path = approvedPath('read');
  const on_unmet = {decision: 'ask', message: 'Select a configuration file inside approved read roots, away from protected files.'};
  const replacement = 'An explicit replacement recipe selects a host file and can control the Docker provider lookup.';
  const compose = 'An explicit Compose control recipe selects a host file.';
  return [
    {command: 'doctor', tool: 'doctor', action: ['--execution'], fields: {'/execution': nonemptyText},
      check: 'replacement-config', reason: replacement},
    {command: 'process-stop', tool: 'process_stop', action: ['--check-replacement'], fields: {'/check_replacement': {exact: true}},
      check: 'replacement-config', reason: replacement},
    {command: 'process-run', tool: 'process_run',
      reason: 'An explicit run configuration can select host commands and grant configured effects to Compose.'},
    {command: 'process-restart', tool: 'process_restart', action: ['--service'], fields: {'/service': nonemptyText}, reason: compose},
    {command: 'process-pause', tool: 'process_pause', reason: compose},
    {command: 'process-resume', tool: 'process_resume', reason: compose},
  ].flatMap(({command, tool, action = [], fields = {}, check = 'config', reason}) => {
    const {executable, arguments: {leading, values: prefix}} = pack.rules.find(rule => rule.id === command).conditions;
    const grammar = {kind: 'options', leading, prefix, operands: true, unknown_options: 'skip',
      flags: ['--json', '--check-replacement', '--allow-self-stop', '--detach', '--show-private', '--wait-ready'],
      values: ['--execution', '--workspace', '-w', '--request-id', '--project', '--set-env',
        '--target', '--service', '--timeout-ms', ...globals]};
    return [
      {id: `cli-${command}-${check}`,
        conditions: {domain: 'argv', executable, arguments: {...grammar, require_all: [...action, '--config']}},
        requires_any: [{argument_paths: {grammar, options: {'--config': {path}}}}], on_unmet, reason},
      {id: `mcp-${tool}-${check}`,
        conditions: {domain: 'mcp', server: 'hub', tool, fields: {...fields, '/config': nonemptyText}},
        requires_any: [{field_paths: {'/config': {absolute: true, path}}}], on_unmet, reason},
    ];
  });
}
