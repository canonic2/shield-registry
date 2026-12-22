// Expected decisions for Workbench 0.29.0's setup, browser runtime and project
// tools, written from its CLI and MCP definitions rather than from the rules.
const cli = [
  ['setup', ['setup'], 'allow'],
  ['setup-project', ['setup', '--project', '.', '--starter'], 'allow'],
  ['setup-page', ['setup', '--page', 'index.html', '--json'], 'allow'],
  ['setup-no-agents', ['setup', '--no-agents', '--config', '.config/workbench.yaml'], 'allow'],
  ['setup-project-scope', ['setup', '--scope', 'project'], 'allow'],
  ['setup-unknown-option', ['setup', '--acme'], 'allow'],
  ['setup-help', ['setup', '--help'], 'allow'],
  ['setup-agent-preview', ['setup', '--agent', 'codex', '--dry-run'], 'allow'],
  ['setup-user-preview', ['setup', '--scope', 'user', '--dry-run'], 'allow'],
  ['setup-agent', ['setup', '--agent', 'codex', '--yes'], 'ask'],
  ['setup-agent-equals', ['setup', '--agent=codex', '--yes'], 'ask'],
  ['setup-select', ['setup', '--select'], 'ask'],
  ['setup-user-scope', ['setup', '--scope', 'user'], 'ask'],
  ['setup-user-scope-equals', ['setup', '--scope=user'], 'ask'],
  ['setup-remove', ['setup', '--remove'], 'ask'],
  ['setup-tool-permissions', ['setup', '--tool-permissions'], 'ask'],
  ['setup-reset-tool-permissions', ['setup', '--reset-tool-permissions'], 'ask'],
  ['setup-outside-project', ['setup', '--project', '/outside/acme'], 'ask'],
  ['setup-outside-config', ['setup', '--no-agents', '--config', '/outside/workbench.yaml'], 'ask'],
  ['setup-product', ['setup', '--product', './workbench-product'], 'ask'],
  ['runtime-install', ['runtime', 'install'], 'allow'],
  ['runtime-install-file', ['runtime', 'install', '--file', 'downloads/runtime.tar.gz'], 'allow'],
  ['runtime-install-outside-file', ['runtime', 'install', '--file', '/outside/runtime.tar.gz'], 'ask'],
  ['runtime-install-outside-file-equals', ['runtime', 'install', '--file=/outside/runtime.tar.gz'], 'ask'],
];

const connection = {workbench: {transport: {type: 'defaults', pack: 'canonic/workbench', integration: 'workbench'},
  agents: {codex: 'workbench'}, packs: {'canonic/workbench': 'workbench'}}};
const mcp = [
  ['project-setup', 'project_setup', {}],
  ['project-setup-page', 'project_setup', {page: 'index.html', dryRun: true}],
  // Workbench refuses this before creating anything.
  ['project-setup-malformed', 'project_setup', {starter: 'yes'}],
  ['page-resolve', 'page_resolve', {}],
];

export const projectSetupCases = {schema_version: 2, cases: [
  ...cli.map(([name, args, expected]) => ({name: `cli-${name}`, argv: ['workbench', ...args], expected})),
  ...mcp.map(([name, tool, arguments_]) => ({name: `mcp-${name}`, mcp: connection, expected: 'allow',
    input: {kind: 'mcp', server: 'workbench', tool, arguments: arguments_, original_input: {}}})),
]};
