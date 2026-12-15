// Independent decisions for Node 0.6.15. A versioned Corepack request runs the
// same package manager as the unversioned one, so each row expects the
// decision of its unversioned form.
const inspect = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

const rows = [
  // Reported in #101, and its unversioned form, which asked before.
  ['reported', ['corepack', 'pnpm@11.9.0', 'list', '--depth', '-1'], inspect],
  ['unversioned-depth', ['corepack', 'pnpm', 'list', '--depth', '-1'], inspect],
  ['tag-why', ['corepack', 'pnpm@latest', 'why', 'react'], inspect],
  ['integrity-json', ['corepack', 'pnpm@11.9.0+sha512.0123abcd', 'ls', '--json'], inspect],
  ['explain', ['corepack', 'pnpm@11', 'explain', 'react'], inspect],
  ['yarn-why', ['corepack', 'yarn@4.5.0', 'why', 'react'], inspect],
  ['npm-ls', ['corepack', 'npm@10.9.0', 'ls'], inspect],
  ['version', ['corepack', 'pnpm@11.9.0', '--version'], inspect],
  ['filter-list', ['corepack', 'pnpm@11.9.0', '--filter', 'web', 'list'], inspect],
  ['folder-list', ['corepack', 'pnpm@11.9.0', '--dir', 'packages/web', 'list'], inspect],
  // Project scripts, as `corepack pnpm run build`.
  ['script', ['corepack', 'pnpm@11.9.0', 'run', 'build'], routine],
  ['script-shorthand', ['corepack', 'pnpm@11.9.0', 'build'], routine],
  ['npm-script', ['corepack', 'npm@10.9.0', 'run', 'build'], routine],
  ['yarn-script', ['corepack', 'yarn@4.5.0', 'run', 'build'], routine],
  ['install', ['corepack', 'pnpm@11.9.0', 'install', '--reporter=append-only'], routine],
  // Unlisted commands ask through the regular review twin. pnpm runs an
  // unknown command as a project script, so use a built-in it doesn't list.
  ['unlisted', ['corepack', 'pnpm@11.9.0', 'dedupe'], review],
  ['npm-unlisted', ['corepack', 'npm@10.9.0', 'frobnicate'], review],
  // Boundaries keep their review or refusal. Loose allows adding a dependency.
  ['add-package', ['corepack', 'pnpm@11.9.0', 'add', 'example'], ['allow', 'ask', 'ask']],
  ['protected-folder', ['corepack', 'pnpm@11.9.0', '--dir', '.shield', 'install', '--reporter=append-only'], review],
  ['secret-config', ['corepack', 'pnpm@11.9.0', 'config', 'get', '_authToken'], deny],
  ['npm-secret-config', ['corepack', 'npm@10.9.0', 'config', 'get', '//registry.npmjs.org/:_authToken'], deny],
  ['wrong-manager', ['corepack', 'pnpm@11.9.0', 'install', '--reporter=append-only'], deny, {package_manager: 'npm'}],
];

// Not a version: these reach no Corepack rule, so only Node's fallback asks.
// Baseline refuses them, so tests check them without Baseline.
export const unversionedRows = [
  ['url-spec', ['corepack', 'pnpm@https://example.com/pnpm.tgz', 'list'], review],
  ['path-spec', ['corepack', 'pnpm@../pnpm', 'list'], review],
  ['other-name', ['corepack', 'pnpmx@11.9.0', 'list'], review],
];

const expand = ([name, argv, decisions, variables]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({name: `corepack-version-${name}-${profile}`,
    profile, argv, expected: decisions[index], ...(variables ? {variables} : {})}));

export const corepackVersionCases = {schema_version: 1, cases: [...rows, ...unversionedRows].flatMap(expand)};
