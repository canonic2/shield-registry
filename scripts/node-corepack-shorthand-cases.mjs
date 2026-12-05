const routine = ['allow', 'allow', 'ask'];
const denied = ['deny', 'deny', 'deny'];
const reviewed = ['ask', 'ask', 'ask'];
const argv = ['corepack', 'pnpm'];
const requests = [
  ['pinned', [...argv, 'check:example'], routine, { package_manager: 'pnpm' }],
  ['unconfigured', [...argv, 'verify'], routine],
  ['arguments', [...argv, 'check:example', '--', '--fix'], routine],
  ['absolute-executable', ['/opt/homebrew/bin/corepack', 'pnpm', 'check:example'], routine],
  ['direct', ['pnpm', 'check:example'], routine],
  ['explicit-run', [...argv, 'run', 'check:example'], routine],
  ['filtered-script', [...argv, '--filter', 'web', 'build'], routine],
  ['wrong-manager', [...argv, 'check:example'], denied, { package_manager: 'npm' }],
  ['exec', [...argv, 'exec', 'tsc'], reviewed],
  ['dlx', [...argv, 'dlx', 'acme-tool'], reviewed],
  ['registry', [...argv, 'check:example', '--registry=https://example.com'], reviewed],
];

export const nodeCorepackShorthandCases = { schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => [
  ...requests.map(([name, argv, decisions, variables]) => ({ name: `corepack-pnpm-${name}-${profile}`, profile, argv,
    expected: decisions[index], ...(variables && { variables }) })),
  { name: `corepack-pnpm-shell-${profile}`, profile, expected: routine[index], variables: { package_manager: 'pnpm' },
    input: { kind: 'shell', dialect: 'bash', dialect_version: null, original_input: {}, source: 'corepack pnpm check:example -- --fix' } },
]) };
