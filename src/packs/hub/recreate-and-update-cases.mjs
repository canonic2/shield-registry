// Independent expected decisions for the commands Hub 0.95.0 and 0.97.0 added.
// Recreating one Compose container is Allow like restarting it, unless it names
// a configuration outside the approved folders. Approving checkout hooks and
// installing an update ask.
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
const member = ['--execution', 'e1', '--target', 'stack', '--service', 'api'];
const fields = {execution: 'e1', target: 'stack', service: 'api'};

const commands = [
  ['recreate', ['process', 'recreate', ...member], 'allow'],
  ['recreate-options', ['--json', 'process', 'recreate', ...member, '-w', 'feature', '--wait-ready', '--timeout-ms', '300000',
    '--request-id', '11111111111111111111111111111111'], 'allow'],
  ['recreate-config', ['process', 'recreate', ...member, '--config', 'README.md'], 'allow'],
  ['recreate-config-outside', ['process', 'recreate', ...member, '--config', '/outside/hub.yml'], 'ask'],
  ['recreate-config-outside-leading', ['--config=/outside/hub.yml', 'process', 'recreate', ...member], 'ask'],
  ['recreate-config-protected', ['process', 'recreate', ...member, '--config', '.git/config'], 'ask'],
  // Hub needs a service and rejects this, but the file is still checked.
  ['recreate-config-outside-no-service', ['process', 'recreate', '--config', '/outside/hub.yml'], 'ask'],
  ['recreate-malformed', ['process', 'recreate', '--service'], 'allow'],
  ['recreate-help', ['process', 'recreate', '--help'], 'allow'],
  ['recreate-help-short', ['process', 'recreate', '-h'], 'allow'],
  ['hook-approve', ['hook', 'approve'], 'ask'],
  ['hook-approve-json', ['--json', 'hook', 'approve', '--project', '.'], 'ask'],
  ['hook-approve-help', ['hook', 'approve', '--help'], 'allow'],
  ['hook-help-subcommand', ['hook', 'help'], 'allow'],
  ['hook-help', ['hook', '-h'], 'allow'],
  ['hook-unlisted', ['hook', 'acme'], 'ask'],
  ['exec-config', ['process', 'exec', '-w', 'feature', '--config', 'README.md', '--', 'echo', 'ok'], 'allow'],
  ['exec-config-outside', ['process', 'exec', '-w', 'feature', '--config', '/outside/hub.yml', '--', 'echo', 'ok'], 'ask'],
  ['exec-config-protected', ['process', 'exec', '-w', 'feature', '--config', '.env', '--', 'echo', 'ok'], 'ask'],
  ['workspace-list-details-branch', ['workspace', 'list', '--details', '--branch', 'main'], 'allow'],
  ['proxy-connect-private-config', ['proxy', 'connect', '--private-config', 'private.json'], 'ask'],
  ['update', ['update'], 'ask'],
  ['update-json', ['--json', 'update'], 'ask'],
  ['update-unknown-option', ['update', '--acme'], 'ask'],
  ['update-separator-check', ['update', '--', '--check'], 'ask'],
  ['update-check-as-value', ['update', '--project', '--check'], 'ask'],
  ['update-check', ['update', '--check'], 'allow'],
  ['update-check-json', ['update', '--check', '--json'], 'allow'],
  ['update-check-leading-json', ['--json', 'update', '--check'], 'allow'],
  ['update-check-unknown-option', ['update', '--check', '--acme'], 'ask'],
  ['update-help', ['update', '--help'], 'allow'],
  // Neighbors keep their decisions.
  ['restart', ['process', 'restart', ...member], 'allow'],
  ['restart-config-outside', ['process', 'restart', ...member, '--config', '/outside/hub.yml'], 'ask'],
  ['process-unlisted', ['process', 'acme'], 'ask'],
  // #182: leading -w/--workspace before a subcommand asks with guidance; valid forms keep their decisions.
  ['leading-w-task-show', ['-w', 'acme', 'task', 'show', '--json'], 'ask'],
  ['leading-w-status', ['-w', 'acme', 'status', '--json'], 'ask'],
  ['leading-json-w-task-show', ['--json', '-w', 'acme', 'task', 'show'], 'ask'],
  ['leading-workspace-task-show', ['--workspace', 'acme', 'task', 'show', '--json'], 'ask'],
  ['leading-workspace-attached-status', ['--workspace=acme', 'status', '--json'], 'ask'],
  ['leading-w-attached-status', ['-wacme', 'status', '--json'], 'ask'],
  ['trailing-w-task-show', ['task', 'show', '-w', 'acme', '--json'], 'allow'],
  ['leading-w-separator', ['-w', 'acme', '--', 'echo', 'ok'], 'allow'],
  ['leading-workspace-attached-separator', ['--workspace=acme', '--', 'echo', 'ok'], 'allow'],
  ['leading-w-shell-only', ['-w', 'acme'], 'ask'],
];
const tools = [
  ['process_recreate', 'service', fields, 'allow'],
  ['process_recreate', 'options', {...fields, wait_ready: true, timeout_ms: 300000}, 'allow'],
  ['process_recreate', 'malformed', {execution: 7}, 'allow'],
  ['process_recreate', 'config-outside', {...fields, config: '/outside/hub.yml'}, 'ask'],
  ['process_recreate', 'config-relative', {...fields, config: 'hub.yml'}, 'ask'],
  ['process_exec', 'config-outside', {workspace: 'feature', command: ['echo', 'ok'], config: '/outside/hub.yml'}, 'ask'],
  ['process_exec', 'config-protected', {workspace: 'feature', command: ['echo', 'ok'], config: '.env'}, 'ask'],
  ['workspace_list', 'details-branch', {details: true, branch: 'main'}, 'allow'],
  ['process_restart', 'service', fields, 'allow'],
  // Hub publishes neither of these over MCP.
  ['hook_approve', 'unlisted', {}, 'ask'],
  ['update', 'unlisted', {}, 'ask'],
];

export const recreateAndUpdateCases = {
  schema_version: 2,
  cases: [
    ...['hub', 'hub.exe'].flatMap(executable => commands.map(([name, args, expected]) => ({
      name: `cli-${executable === 'hub' ? '' : 'windows-'}0-97-${name}`, argv: [executable, ...args], expected}))),
    {name: 'cli-home-0-97-trace-outside-project', argv: ['/Users/acme/.local/bin/hub', 'trace', 'list', '--project', '/outside/acme'], expected: 'ask'},
    {name: 'cli-home-0-97-report-outside-baseline', argv: ['/Users/acme/.local/bin/hub', 'report', 'benchmark', '--baseline', '/outside/base.json'], expected: 'ask'},
    ...tools.map(([tool, name, args, expected]) => ({name: `mcp-0-97-${tool}-${name}`,
      mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}, expected})),
  ],
};
