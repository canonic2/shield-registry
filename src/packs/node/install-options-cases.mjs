const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

const rows = [
  ['reported', ['corepack', 'pnpm', 'install', '--reporter=append-only'], routine],
  ['direct', ['pnpm', 'install', '--reporter=ndjson'], routine],
  ['alias', ['pn', 'i', '--no-frozen-lockfile', '--lockfile-only'], routine],
  ['filter', ['pnpm', '--filter', 'web', 'install', '--reporter=append-only'], routine],
  ['recursive', ['pnpm', '-r', 'install', '--lockfile-only'], routine],
  ['corepack-filter', ['corepack', 'pnpm', '--filter=web', 'i', '--reporter=append-only'], routine],
  ['corepack-recursive', ['corepack', 'pnpm', '--recursive', 'install', '--no-frozen-lockfile'], routine],
  ['corepack-folder', ['corepack', 'pnpm', '--dir', 'packages/web', 'install', '--reporter=append-only'], routine],
  ['corepack-attached-folder', ['corepack', 'pnpm', '--dir=packages/web', 'install', '--reporter=append-only'], routine],
  ['protected-folder', ['corepack', 'pnpm', '--dir', '.shield', 'install', '--reporter=append-only'], review],
  ['protected-attached-folder', ['corepack', 'pnpm', '--dir=.git', 'install', '--reporter=append-only'], review],
  ['unfamiliar-flag', ['corepack', 'pnpm', 'install', '--future-output-option'], routine],
  ['unfamiliar-value', ['pnpm', 'install', '--future-output-format=compact'], routine],
  ['missing-value', ['corepack', 'pnpm', 'install', '--reporter'], routine],
  ['skip-scripts', ['corepack', 'pnpm', 'install', '--ignore-scripts', '--reporter=append-only'], routine],
  ['named-package', ['corepack', 'pnpm', 'install', 'example', '--reporter=append-only'], review],
  ['detached-value', ['corepack', 'pnpm', 'install', '--reporter', 'append-only'], review],
  ['delimiter-package', ['corepack', 'pnpm', 'install', '--', '--reporter=append-only'], review],
  ['registry', ['corepack', 'pnpm', 'install', '--registry=https://example.com'], review],
  ['store', ['pnpm', 'install', '--store-dir=/outside/store'], review],
  ['dir', ['corepack', 'pnpm', 'install', '--dir=/outside'], review],
  ['short-dir', ['pnpm', 'install', '-C/outside'], review],
  ['cluster-global', ['corepack', 'pnpm', 'install', '-rg'], review],
  ['global', ['corepack', 'pnpm', 'install', '--global'], review],
  ['config', ['corepack', 'pnpm', 'install', '--config.registry=https://example.com'], review],
  ['scoped-registry', ['pnpm', 'install', '--@acme:registry=https://example.com'], review],
  ['pnpmfile', ['pnpm', 'install', '--pnpmfile=/outside/hook.cjs'], review],
  ['checksums', ['pnpm', 'install', '--update-checksums'], review],
  ['integrity', ['pnpm', 'install', '--no-verify-store-integrity'], review],
  ['build-trust', ['corepack', 'pnpm', 'install', '--dangerously-allow-all-builds'], review],
  ['code-path', ['corepack', 'pnpm', 'install', '--reporter=/outside/reporter.cjs'], review],
  ['wrong-manager', ['corepack', 'pnpm', 'install', '--reporter=append-only'], deny, {package_manager: 'npm'}],
];

export const installOptionsCases = {schema_version: 1, cases: rows.flatMap(([name, argv, decisions, variables]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({name: `install-options-${name}-${profile}`,
    profile, argv, expected: decisions[index], ...(variables ? {variables} : {})})))};
