// Independent expected decisions for Node 0.6.11 (issue #66). Each unlisted
// package-manager command asks in every profile, as the pack's review rules
// say. scripts/node-unlisted-review.test.mjs also checks these rows with
// Baseline installed, where they used to be denied.
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

export const nodeUnlistedReviewRows = [
  ['reported-yarn-dedupe', ['yarn', 'dedupe', 'pg'], review],
  ['yarnpkg-dedupe', ['yarnpkg', 'dedupe', 'pg'], review],
  ['yarn-absolute-dedupe', ['/opt/homebrew/bin/yarn', 'dedupe', 'pg'], review],
  ['yarn-dedupe-check', ['yarn', 'dedupe', '--check'], review],
  ['yarn-unplug', ['yarn', 'unplug', 'pg'], review],
  ['pnpm-dedupe', ['pnpm', 'dedupe'], review],
  ['pn-dedupe', ['pn', 'dedupe'], review],
  ['pnpm-absolute-dedupe', ['/usr/local/bin/pnpm', 'dedupe', '--check'], review],
  ['npm-dedupe', ['npm', 'dedupe'], review],
  ['npm-absolute-dedupe', ['/opt/homebrew/bin/npm', 'dedupe', '--dry-run'], review],
  ['npm-prune', ['npm', 'prune', '--omit', 'dev'], review],
  ['corepack-pnpm-dedupe', ['corepack', 'pnpm', 'dedupe'], review],
  ['corepack-yarn-dedupe', ['corepack', 'yarn', 'dedupe', 'pg'], review],
  ['corepack-npm-dedupe', ['corepack', 'npm', 'dedupe'], review],
  // The pack still denies an explicit request for a credential setting.
  ['npm-credential-setting', ['npm', 'get', '//registry.npmjs.org/:_authToken'], deny],
];

export const nodeUnlistedReviewCases = {
  schema_version: 1,
  cases: nodeUnlistedReviewRows.flatMap(([name, argv, decisions]) => ['loose', 'recommended', 'strict'].map((profile, index) => ({
    name: `unlisted-review-${name}-${profile}`, profile, argv, expected: decisions[index],
  }))),
};
