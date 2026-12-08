const cli = [
  ['config-leading', ['gate', '--config=fixtures/gate.yml', 'status'], 'allow'],
  ['config-after-command', ['gate', 'status', '--config', 'fixtures/gate.yml', '--json'], 'allow'],
  ['config-outside', ['gate', 'status', '--config=/outside/gate.yml'], 'deny'],
  ['config-protected', ['gate', 'status', '--config', '.shield/config.yml'], 'deny'],
  ['config-credentials', ['gate', 'diff', '--config=.mcp.json'], 'deny'],
  ['config-diff-operand', ['gate', 'diff', '--', '--config=/outside/gate.yml'], 'allow'],
  ['config-help', ['gate', 'status', '--config=/outside/gate.yml', '--help'], 'allow'],
  ['config-docs', ['gate', '--config=/outside/gate.yml', 'docs', 'list'], 'allow'],
];

// These existing requests select unapproved files or use an MCP path with no
// known base directory. The successor refuses them in every profile.
export const retainedGateConfigRefusals = [
  ...['project-setup-preview-config-outside', 'config-status-outside', 'config-leading-outside',
    'config-status-escape', 'config-sync-outside', 'config-discard-outside', 'config-discard-preview-outside',
    'config-force-push-outside', 'config-branch-force-outside'].map(name => `current-cli-${name}`),
  ...['project-setup-preview-config-outside', 'config-relative', 'config-outside', 'config-outside-stage',
    'config-outside-worktree-add', 'config-outside-sync', 'config-outside-discard',
    'config-outside-discard-preview', 'config-outside-retained',
    // A read-only preview still reads the selected policy file.
    'sync-readonly-preview'].map(name => `current-mcp-${name}`),
].flatMap(name => ['loose', 'recommended', 'strict'].map(profile => `${name}-${profile}`));

const mcp = {gate: {transport: {type: 'stdio', command: 'gate', args: ['mcp', 'serve'], env: {}},
  agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};
const calls = [
  ['config-omitted', 'status', {}, 'allow'],
  ['config-outside', 'status', {config: '/outside/gate.yml'}, 'deny'],
  ['config-relative', 'diff', {config: 'gate.yml'}, 'deny'],
  ['config-malformed', 'status', {config: 42}, 'allow'],
  ['config-docs', 'docs_read', {path: 'cli.md', config: '/outside/gate.yml'}, 'allow'],
  ['config-current-push', 'push_preview', {config: '/outside/gate.yml'}, 'deny'],
];

export const gateConfigPathCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => [
  ...cli.map(([name, argv, expected]) => ({name: `cli-${name}-${profile}`, profile, argv, expected})),
  ...calls.map(([name, tool, arguments_, expected]) => ({name: `mcp-${name}-${profile}`, profile, mcp, expected,
    input: {kind: 'mcp', server: 'gate', tool, arguments: arguments_, original_input: {}}})),
])};
