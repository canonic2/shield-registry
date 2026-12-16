// Independent expected decisions for `hub mcp auth relay` and the Hub 0.87.0
// agent_stop effect, written from Hub's CLI help and MCP catalog.
const relay = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const routine = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const unlisted = {loose: 'allow', recommended: 'ask', strict: 'ask'};
const address = 'http://127.0.0.1:4851/mcp/3f9c2a7e-5b1d-4e8a-9c64-0d2f71b8a913/slack';
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};

const commands = [
  ['address', ['mcp', 'auth', 'relay', address], relay],
  ['json', ['mcp', 'auth', 'relay', address, '--json'], relay],
  ['leading-project', ['--project', '.', 'mcp', 'auth', 'relay', address], relay],
  ['interleaved-config', ['mcp', '--config', 'hub.yml', 'auth', 'relay', address], relay],
  // Hub refuses these itself before contacting anything.
  ['missing-address', ['mcp', 'auth', 'relay'], relay],
  ['remote-address', ['mcp', 'auth', 'relay', 'https://mcp.example.com/mcp'], relay],
  ['unknown-option', ['mcp', 'auth', 'relay', '--port', '4852', address], relay],
  ['help', ['mcp', 'auth', 'relay', '--help'], 'allow'],
  ['help-short', ['mcp', 'auth', 'relay', '-h'], 'allow'],
  // Neighbors keep their own decisions.
  ['headers', ['mcp', 'auth', 'headers'], routine],
  ['manager-status', ['mcp', 'auth', 'manager', 'status'], 'allow'],
  ['neighbor', ['mcp', 'auth', 'relays', address], unlisted],
  ['unknown-auth-command', ['mcp', 'auth', 'forward', address], unlisted],
];

// Hub 0.87.0's agent_stop also stops a terminal the calling connection
// started. 0.1.22 allowed agent_stop in every profile; that stays.
const tools = [
  ['agent_stop', 'terminal-execution', {agent: 'exec-0123456789abcdef'}, 'allow'],
  ['agent_stop', 'agent-id', {agent: 'a1', workspace: 'acme-feature'}, 'allow'],
  ['auth_relay', 'unlisted', {address}, unlisted],
];

export const authRelayCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap(profile => {
  const decide = expected => typeof expected === 'string' ? expected : expected[profile];
  return [
    ...commands.map(([name, args, expected]) => ({name: `cli-auth-relay-${name}-${profile}`, profile,
      argv: ['hub', ...args], expected: decide(expected)})),
    ...tools.map(([tool, name, args, expected]) => ({name: `mcp-${tool}-${name}-${profile}`, profile,
      mcp: {hub: connection}, input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}},
      expected: decide(expected)})),
  ];
})};
