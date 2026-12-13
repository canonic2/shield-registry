// Independent expected decisions for the trace surface, including interactions
// with foreground starts and existing prompt-file protections.
const id = '0123456789abcdef0123456789abcdef';
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
const unlisted = {loose: 'allow', recommended: 'ask', strict: 'ask'};
const commands = [
  ['list', ['trace', 'list'], 'allow'],
  ['filter', ['trace', 'list', '--tag', 'library=graphify', '--limit', '5', '--json'], 'allow'],
  ['show-span', ['trace', 'show', id, '--span'], 'allow'],
  ['project-interleaved', ['trace', '--project', '.', 'list'], 'allow'],
  ['outside-project', ['--project', '/outside/trace-project', 'trace', 'list'], 'ask'],
  ['protected-config', ['trace', 'list', '--config', '.env'], 'ask'],
  ['protected-agent-config', ['trace', 'prune', '--yes', '--agent-config', '.claude/settings.json'], 'ask'],
  ['list-all', ['trace', 'list', '--all-projects'], 'ask'],
  ['show-all', ['trace', 'show', id, '--span', '--all-projects', '--json'], 'ask'],
  ['preview-pruning', ['trace', 'prune'], 'allow'],
  ['apply-pruning', ['trace', 'prune', '--yes'], {strict: 'ask'}],
  ['apply-pruning-future-option', ['trace', 'prune', '--future-option', '--yes'], {strict: 'ask'}],
  ['help', ['trace', '--help'], 'allow'],
  ['help-short', ['trace', '-h'], 'allow'],
  ['help-command', ['trace', 'help', 'prune'], 'allow'],
  ['future-option', ['trace', 'list', '--future-output'], 'allow'],
  ['malformed-tag', ['trace', 'list', '--tag'], 'allow'],
  ['unlisted-delete', ['trace', 'delete', id, '--yes'], unlisted],
  ['neighbor', ['trace-everything', 'list'], unlisted],
  ['tagged-start', ['agent', 'start', 'claude', '--tag', 'library=serena'], 'allow'],
  ['tagged-background', ['agent', 'start', 'codex', '--background', '--tag', 'library=graphify'], 'allow'],
  ['tagged-file', ['agent', 'start', 'claude', '--tag', 'library=serena', '--prompt-file', 'notes/prompt.md'], 'allow'],
  ['tagged-sensitive-file', ['agent', 'start', 'claude', '--tag', 'library=serena', '--prompt-file', '.env'], 'ask'],
  ['tagged-outside-file', ['agent', 'start', 'codex', '--background', '--tag', 'library=graphify',
    '--prompt-file=/outside/prompt.md'], 'ask'],
];
const tools = [
  ['trace_list', 'filter', {tags: {library: 'serena'}, limit: 10}, 'allow'],
  ['trace_show', 'span', {id, span: true}, 'allow'],
  ['trace_list', 'malformed', {tags: 'not-an-object'}, 'allow'],
  ['trace_delete', 'unlisted', {id}, unlisted],
  ['agent_start', 'tagged', {kind: 'claude', tags: {library: 'serena'}}, 'allow'],
];
const decision = (expected, profile) => typeof expected === 'string' ? expected : expected[profile] ?? 'allow';

export const traceCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => [
  ...commands.map(([name, args, expected]) => ({name: `cli-trace-${name}-${profile}`, profile,
    argv: ['hub', ...args], expected: decision(expected, profile)})),
  ...tools.map(([tool, name, args, expected]) => ({name: `mcp-${tool}-${name}-${profile}`, profile,
    mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}},
    expected: decision(expected, profile)})),
  {name: `mcp-trace-alias-${profile}`, profile,
    mcp: {workspaces: {...connection, agents: {claude: 'workspaces', codex: 'workspaces'},
      transport: {type: 'stdio', command: '/usr/local/bin/hub', args: ['mcp', 'serve'], env: {}}}},
    input: {kind: 'mcp', server: 'workspaces', tool: 'trace_list', arguments: {}, original_input: {}}, expected: 'allow'},
])};
