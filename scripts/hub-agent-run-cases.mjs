const probes = [
  ['claude', 'agent_run', { kind: 'claude', prompt: 'Read the Acme report.' }, 'allow'],
  ['codex', 'agent_run', { kind: 'codex', workspace: 'feature', prompt: 'Read the Acme report.' }, 'allow'],
  ['resume', 'agent_run', { kind: 'codex', prompt: 'Summarize the report.', resume: 'agent-relay-resume:fixture' }, 'allow'],
  ['malformed', 'agent_run', { kind: 7, prompt: null }, 'allow'],
  ['unlisted', 'agent_run_extra', {}, 'ask'],
];

export const hubAgentRunCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => probes.map(([name, tool, args, decision]) => ({
    name: `mcp-agent-run-${name}-${profile}`,
    profile,
    mcp: { hub: {
      transport: { type: 'defaults', pack: 'canonic/hub', integration: 'hub' },
      agents: { codex: 'hub', claude: 'hub' },
      packs: { 'canonic/hub': 'hub' },
    } },
    input: { kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {} },
    expected: profile === 'loose' ? 'allow' : decision,
  }))),
};
