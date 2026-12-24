// Independent expected decisions for Hub's settings, and for commands run
// through `hub -- COMMAND` and `hub workspace create -- COMMAND`.
import {settingCases} from '../shared/action-settings.mjs';

const binding = {hub: {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}}};
const hub = (...argv) => ({argv: ['hub', ...argv]});
const mcp = (tool, args) => ({mcp: binding, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}});
const endpoint = (...argv) => hub('proxy', 'endpoint', '--remote-project', 'project-1', ...argv);
const route = (...argv) => hub('proxy', 'route', '--remote-project', 'project-1', ...argv);
const other = 'https://controller.example.com';
const remote = {remote_project: 'project-1'};
const created = {...remote, name: 'Events', method: 'POST', path: '/events', request_id: 'retry-1'};

export const actionSettingCases = settingCases('setting', ['workspace_removal', 'public_routes'], {
  follows: [
    ['remove', hub('workspace', 'remove', '-w', 'feature', '--confirm', 'digest'), 'workspace_removal'],
    ['remove-json', hub('--json', 'workspace', 'remove', '--workspace=feature', '--confirm=digest'), 'workspace_removal'],
    ['remove-several', hub('workspace', 'remove', 'one', 'two', '--confirm', 'digest'), 'workspace_removal'],
    ['remove-forget', hub('workspace', 'remove', '-w', 'feature', '--forget', '--confirm', 'digest'), 'workspace_removal'],
    // Hub asks about these itself unless `approvals` in .hub/config.yml allows them.
    ['mcp-remove', mcp('workspace_remove', {workspace: 'feature'}), 'workspace_removal'],
    ['mcp-remove-several', mcp('workspace_remove', {workspaces: ['one', 'two']}), 'workspace_removal'],
    ['mcp-remove-forget', mcp('workspace_remove', {workspace: 'feature', forget: true}), 'workspace_removal'],
    ['mcp-remove-discard', mcp('workspace_remove', {workspace: 'feature', discard_changes: true}), 'workspace_removal'],
    ['mcp-data-reset', mcp('workspace_data_reset', {workspace: 'feature'}), 'workspace_removal'],
    ['endpoint-create', endpoint('create', '--name', 'Callback', '--method', 'GET', '--path', '/callback', '--request-id', 'r1'), 'public_routes'],
    ['endpoint-rename', endpoint('rename', 'endpoint-1', '--name', 'Login', '--revision', '2'), 'public_routes'],
    ['endpoint-pause', endpoint('pause', 'endpoint-1', '--revision', '2'), 'public_routes'],
    ['endpoint-resume', endpoint('resume', 'endpoint-1', '--revision=3', '--json'), 'public_routes'],
    ['route-create', route('create', 'endpoint-1', '--method', 'POST', '--path', '/webhook', '--request-id', 'r2'), 'public_routes'],
    ['route-update', route('update', 'route-1', '--revision', '2', '--enabled', 'false'), 'public_routes'],
    ['route-unassign', route('update', 'route-1', '--revision', '2', '--unassign'), 'public_routes'],
    ['route-default-controller', route('update', 'route-1', '--revision', '2', '--controller', 'https://app.canonic.sh'), 'public_routes'],
    ['mcp-endpoint-create', mcp('proxy_endpoint_create', created), 'public_routes'],
    ['mcp-endpoint-pause', mcp('proxy_endpoint_pause', {...remote, endpoint_id: 'endpoint-1', revision: 2}), 'public_routes'],
    ['mcp-route-create', mcp('proxy_route_create', {...remote, endpoint_id: 'endpoint-1', method: 'GET', path: '/a', request_id: 'r3'}), 'public_routes'],
    ['mcp-route-update', mcp('proxy_route_update', {...remote, route_id: 'route-1', revision: 2, enabled: false}), 'public_routes'],
  ],
  always: [
    ['remove-review', hub('workspace', 'remove', '-w', 'feature'), 'allow'],
    ['remove-dry-run', hub('workspace', 'remove', '-w', 'feature', '--dry-run'), 'allow'],
    ['remove-discard', hub('workspace', 'remove', '-w', 'feature', '--discard-changes', '--confirm', 'digest'), 'ask'],
    ['remove-discard-forget', hub('workspace', 'remove', '-w', 'feature', '--forget', '--discard-changes'), 'ask'],
    ['mcp-remove-preview', mcp('workspace_remove_preview', {workspace: 'feature'}), 'allow'],
    ['data-reset', hub('workspace', 'data-reset', '-w', 'feature', '--confirm', 'digest'), 'ask'],
    ['endpoint-delete', endpoint('delete', 'endpoint-1', '--revision', '3'), 'ask'],
    ['route-delete', route('delete', 'route-1', '--revision', '3'), 'ask'],
    ['endpoint-other-controller', endpoint('pause', 'endpoint-1', '--revision', '2', '--controller', other), 'ask'],
    ['endpoint-other-controller-first', hub('proxy', 'endpoint', `--controller=${other}`, '--remote-project', 'project-1', 'pause', 'endpoint-1', '--revision', '2'), 'ask'],
    ['route-private-ca', route('update', 'route-1', '--revision', '2', '--controller-ca', '/outside/ca.pem'), 'ask'],
    ['login', hub('proxy', 'login', '--device'), 'ask'],
    ['connect', hub('proxy', 'connect', '--remote-project', 'project-1', '-w', 'feature', '--service', 'web'), 'ask'],
    ['mcp-endpoint-delete', mcp('proxy_endpoint_delete', {...remote, endpoint_id: 'endpoint-1', revision: 2}), 'ask'],
    ['mcp-route-delete', mcp('proxy_route_delete', {...remote, route_id: 'route-1', revision: 2}), 'ask'],
    ['mcp-route-other-controller', mcp('proxy_route_update', {...remote, route_id: 'route-1', revision: 2, controller: other}), 'ask'],
    ['mcp-endpoint-private-ca', mcp('proxy_endpoint_create', {...created, controller_ca: '/outside/ca.pem'}), 'ask'],
    ['mcp-connect', mcp('proxy_connect', {...remote, workspace: 'feature', services: ['web']}), 'ask'],
    // Like `hub process exec`, which runs any program without asking.
    ['command', hub('--', 'pnpm', 'test'), 'allow'],
    ['command-json', hub('--json', '--', 'codex'), 'allow'],
    ['command-project', hub('--project', '.', '--', 'codex'), 'allow'],
    ['command-workspace', hub('-w', 'feature', '--', 'codex'), 'allow'],
    ['command-workspace-long', hub('--workspace=feature', '--', 'pnpm', 'test'), 'allow'],
    ['create-command', hub('workspace', 'create', 'feature', '--', 'codex'), 'allow'],
    ['create-command-project', hub('--project', '.', 'workspace', 'create', 'feature', '--', 'codex'), 'allow'],
    ['command-config', hub('--config', '/outside/hub.yml', '--', 'codex'), 'ask'],
    ['exec-all-workspaces', hub('process', 'exec', '--all-workspaces', '--', 'pwd'), 'ask'],
  ],
});

/** Retained fixtures that no longer ask by default. */
export const nowAllowed = [
  // workspace_removal
  'cli-remove-confirm-recommended', 'cli-remove-confirm-attached-recommended', 'cli-remove-forget-recommended',
  'cli-report-analysis-workspace-keep-record-confirmed',
  // public_routes
  ...['endpoint-create', 'endpoint-rename', 'endpoint-pause', 'endpoint-resume', 'route-create', 'route-update']
    .map(name => `cli-proxy-${name}-recommended`),
  ...['endpoint_create', 'endpoint_rename', 'endpoint_pause', 'endpoint_resume', 'route_create', 'route_update']
    .map(name => `mcp-tool-proxy_${name}-recommended`),
  ...['endpoint-create-missing-path', 'update-assignment', 'update-malformed'].map(name => `mcp-proxy-${name}-recommended`),
  // Commands after `--`
  'raw-shortcut-recommended', 'cli-create-command-recommended', 'cli-create-command-json-recommended',
  'cli-help-after-separator-recommended', 'cli-help-workspace-shell-recommended',
  ...['', '-empty', '-json', '-project', '-workspace', '-workspace-long'].map(form => `cli-shortcut${form}-recommended`),
];
