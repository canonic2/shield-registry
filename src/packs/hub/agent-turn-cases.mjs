// Independent expected decisions for the agent terminal control Hub 0.92.0
// added: reading, interrupting and answering an agent are Allow, and unlisted
// agent commands and tools keep their review.
const id = '0123456789abcdef0123456789abcdef';
const question = '3f9c2b7a10d4e685';
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};

const commands = [
  ['read-rendered', ['agent', 'read', id, '--rendered'], 'allow'],
  ['read-tail', ['agent', 'read', id, '--tail', '100'], 'allow'],
  ['read-page', ['--project', '.', 'agent', 'read', id, '--json', '--cursor', 'opaque', '--limit', '4096'], 'allow'],
  ['read-help', ['agent', 'read', '--help'], 'allow'],
  ['interrupt', ['agent', 'interrupt', id], 'allow'],
  ['interrupt-json', ['--json', 'agent', 'interrupt', id], 'allow'],
  ['interrupt-help', ['agent', 'interrupt', '-h'], 'allow'],
  ['answer', ['agent', 'answer', id, '--question', question, '--option', 'JSON Lines'], 'allow'],
  ['answer-help', ['agent', 'answer', '--help'], 'allow'],
  // Hub rejects these itself; nothing is read or sent.
  ['read-malformed', ['agent', 'read', '--tail', 'all'], 'allow'],
  ['answer-malformed', ['agent', 'answer', id], 'allow'],
  // New options on commands with their own rules.
  ['start-resume', ['agent', 'start', 'claude', '--background', '--resume', id, '--prompt', 'Now add the tests'], 'allow'],
  ['start-end-on-done', ['agent', 'start', 'claude', '--background', '--end-on-done', '--prompt', 'Review Acme'], 'allow'],
  ['start-resume-protected-prompt', ['agent', 'start', 'claude', '--resume', id, '--prompt-file', '.env'], 'ask'],
  ['exec-cwd', ['process', 'exec', '-w', 'feature', '--cwd', 'packages/api', '--', 'pnpm', 'test'], 'allow'],
  // Neighbors keep their decisions.
  ['attach', ['agent', 'attach', id], 'allow'],
  ['message', ['agent', 'message', id, '--prompt', 'Continue'], 'allow'],
  ['unlisted-command', ['agent', 'publish', id], 'ask'],
];
const tools = [
  ['agent_interrupt', 'execution', {execution: id}, 'allow'],
  ['agent_interrupt', 'malformed', {execution: []}, 'allow'],
  ['agent_answer', 'option', {execution: id, question, option: 'JSON Lines'}, 'allow'],
  ['agent_answer', 'malformed', {execution: id}, 'allow'],
  ['agent_terminal_read', 'rendered', {execution: id, rendered: true}, 'allow'],
  ['agent_terminal_read', 'tail', {execution: id, tail: 100}, 'allow'],
  ['agent_start', 'resume', {kind: 'claude', resume: id, end_on_done: true, prompt: 'Now add the tests'}, 'allow'],
  ['process_exec', 'cwd', {command: ['pnpm', 'test'], cwd: 'packages/api'}, 'allow'],
  // Hub publishes no MCP tool that takes over a terminal.
  ['agent_attach', 'unlisted', {execution: id}, 'ask'],
];

export const agentTurnCases = {
  schema_version: 2,
  cases: [
    ...commands.map(([name, args, expected]) => ({name: `cli-agent-turn-${name}`, argv: ['hub', ...args], expected})),
    ...tools.map(([tool, name, args, expected]) => ({name: `mcp-${tool}-turn-${name}`,
      mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}, expected})),
  ],
};
