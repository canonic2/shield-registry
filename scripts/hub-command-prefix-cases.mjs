import {binding} from './hub-cases.mjs';
import {compatibleCommands, groupHelpCommands, namedCommands} from './hub-command-inventory.mjs';

const execution = '0123456789abcdef0123456789abcdef';
const allow = ['allow', 'allow', 'allow'];
const ask = ['ask', 'ask', 'ask'];
const routine = ['allow', 'allow', 'ask'];
const destroy = ['ask', 'ask', 'deny'];
const stop = ['hub', 'process', 'stop', '--execution', execution];
const cli = [
  ['stop', stop, routine],
  ['stop-absolute', ['/opt/homebrew/bin/hub', ...stop.slice(1)], routine],
  ['stop-windows', ['hub.exe', ...stop.slice(1)], routine],
  ['stop-leading-json', ['hub', '--json', ...stop.slice(1)], routine],
  ['stop-leading-project', ['hub', '--project', '/acme', ...stop.slice(1)], routine],
  ['stop-workspace', ['hub', 'process', 'stop', '-w', 'feature'], routine],
  ['stop-malformed', stop.slice(0, -1), routine],
  ['stop-protected-config', [...stop, '--check-replacement', '--config=.codex/config.toml'], ask],
  ['allow-list', ['hub', 'process', 'list'], allow],
  ['batch-exec', ['hub', 'process', 'exec', '--all-workspaces', '--', 'pwd'], ask],
  ['batch-exec-child-dry-run', ['hub', 'process', 'exec', '--all-workspaces', '--', 'program', '--dry-run'], ask],
  ['batch-exec-preview', ['hub', 'process', 'exec', '--dry-run', '--all-workspaces', '--', 'pwd'], routine],
  ['batch-exec-preview-jobs', ['hub', '--project=.', 'process', 'exec', '--all-workspaces', '--jobs', '2', '--dry-run', '--', 'pwd'], routine],
  ['batch-exec-preview-outside', ['hub', 'process', 'exec', '--all-workspaces', '--project=/outside', '--dry-run', '--', 'pwd'], ask],
  ['batch-exec-preview-protected', ['hub', 'process', 'exec', '--all-workspaces', '--project=.shield', '--dry-run', '--', 'pwd'], ask],
  ['batch-exec-preview-invalid-jobs', ['hub', 'process', 'exec', '--all-workspaces', '--jobs=0', '--dry-run', '--', 'pwd'], routine],
  ['exec-child-all-workspaces', ['hub', 'process', 'exec', '--', 'program', '--all-workspaces'], routine],
  ['always-ask', ['hub', 'config', 'secrets-sync', 'billing', 'APP_ENV_FILE'], ask],
  ['always-ask-help', ['hub', 'config', 'secrets-sync', '--help'], allow],
  ['destroy', ['hub', 'workspace', 'remove', 'feature', '--discard-changes'], destroy],
  ['help-with-output', ['hub', 'task', 'export', '--output', '/outside/task.json', '--help'], ask],
  ['raw-shortcut', ['hub', '--', 'true'], ask],
  ['unknown-command', ['hub', 'not-a-command'], ['allow', 'ask', 'ask']],
  ['private-worker', ['hub', 'hook-child'], ask],
];

export const setting = 'codex_host_hub_commands';
export const prefixSettings = {variables: {[setting]: 'enabled'}};
export const prefixCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => [
    ...cli.map(([name, argv, expected]) => ({name: `${name}-${profile}`, profile, argv, ...prefixSettings, expected: expected[index]})),
    {name: `mcp-stop-${profile}`, profile, mcp: binding(), ...prefixSettings, expected: routine[index],
      input: {kind: 'mcp', server: 'hub', tool: 'process_stop', arguments: {execution}, original_input: {}}},
    ...['agent_run', 'agent_run_relay'].map(tool => ({name: `${tool}-${profile}`, profile, mcp: binding(),
      ...prefixSettings, expected: 'allow', input: {kind: 'mcp', server: 'hub', tool,
        arguments: {kind: 'claude', prompt: 'Read the Acme report.'}, original_input: {}}})),
    ...[...namedCommands, ...compatibleCommands, ...groupHelpCommands].map(words => ({
      name: `help-${words.join('-')}-${profile}`, profile, argv: ['hub', ...words, '--help'], ...prefixSettings, expected: 'allow',
    })),
  ]),
};
