// Foreground and background select terminal attachment, not permission authority.
// Keep prompt-file protections while allowing either launch mode in every profile.
const inputs = [
  ['foreground', ['agent', 'start', 'claude'], 'allow'],
  ['background', ['agent', 'start', 'claude', '--background'], 'allow'],
  ['background-json', ['--json', 'agent', 'start', 'codex', '--background'], 'allow'],
  ['background-file', ['agent', 'start', 'claude', '--background', '--prompt-file', 'notes/prompt.md'], 'allow'],
  ['background-file-after', ['agent', 'start', 'codex', '--prompt-file=notes/prompt.md', '--background'], 'allow'],
  ['background-sensitive-file', ['agent', 'start', 'claude', '--background', '--prompt-file', '.env'], 'ask'],
  ['background-outside-file', ['agent', 'start', 'codex', '--background', '--prompt-file=/outside/prompt.md'], 'ask'],
  ['malformed-background', ['agent', 'start', 'claude', '--background=unexpected'], 'allow'],
  ['future-flag-file', ['agent', 'start', 'claude', '--future-flag', '--prompt-file', 'notes/prompt.md'], 'allow'],
  ['future-flag-sensitive-file', ['agent', 'start', 'claude', '--future-flag', '--prompt-file', '.env'], 'ask'],
];

export const foregroundCases = ['loose', 'recommended', 'strict'].flatMap(profile =>
  inputs.map(([name, args, expected]) => ({
    name: `cli-agent-start-${name}-${profile}`, profile, argv: ['hub', ...args], expected,
  })));
