// Independent expected decisions for Node 0.6.8 (issue #56). The plain Yarn
// version probe matches the `--cwd` form: routine outside Strict, reviewed in
// Strict. Every other Node invocation through Yarn keeps its review.
const profiles = ['loose', 'recommended', 'strict'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

export const nodeYarnNodeVersionRows = [
  ['version', ['yarn', 'node', '--version'], routine],
  ['short-version', ['yarn', 'node', '-v'], routine],
  ['yarnpkg', ['yarnpkg', 'node', '--version'], routine],
  ['absolute-yarn', ['/opt/homebrew/bin/yarn', 'node', '-v'], routine],
  ['cwd-form', ['yarn', '--cwd', '.', 'node', '--version'], routine],
  ['yarn-version', ['yarn', '--version'], ['allow', 'allow', 'allow']],
  ['missing-version', ['yarn', 'node'], review],
  ['extra-argument', ['yarn', 'node', '--version', 'extra'], review],
  ['repeated-version', ['yarn', 'node', '--version', '--version'], review],
  ['preload-after', ['yarn', 'node', '--version', '--require=./hook.cjs'], review],
  ['preload-before', ['yarn', 'node', '--require', './hook.cjs', '--version'], review],
  ['inline-code', ['yarn', 'node', '-e', 'console.log(process.version)'], review],
  ['print-code', ['yarn', 'node', '-p', 'process.version'], review],
  ['script', ['yarn', 'node', 'scripts/version.mjs'], review],
  ['delimiter', ['yarn', 'node', '--', '--version'], review],
  ['different-manager', ['yarn', 'node', '--version'], deny, {package_manager: 'pnpm'}],
];

export const nodeYarnNodeVersionCases = {
  schema_version: 1,
  cases: nodeYarnNodeVersionRows.flatMap(([name, argv, decisions, variables]) => profiles.map((profile, index) => ({
    name: `yarn-node-${name}-${profile}`, profile, argv, expected: decisions[index],
    ...(variables && {variables}),
  }))),
};
