// Independent expected decisions for Gate 0.2.24. Gate 0.41.0 reads a leading
// `-C <folder>` as `--project <folder>`, so each form decides as its
// `--project` twin does; `-C` after the operation keeps its own meaning.
const outside = '/outside/other';
const lease = '0123456789abcdef0123456789abcdef01234567';

// [name, argv, loose, recommended, strict]
const cli = [
  ['status-current', ['gate', '-C', '.', 'status'], 'allow', 'allow', 'allow'],
  ['status-outside', ['gate', '-C', outside, 'status'], 'ask', 'ask', 'ask'],
  ['status-protected', ['gate', '-C', '.ssh', 'status'], 'ask', 'ask', 'ask'],
  ['rebase-outside', ['gate', '-C', outside, 'rebase', 'origin/main'], 'ask', 'ask', 'ask'],
  ['merge-outside', ['gate', '-C', outside, 'merge', 'feature'], 'ask', 'ask', 'ask'],
  ['commit-outside', ['gate', '-C', outside, 'commit', '-m', 'Fix'], 'ask', 'ask', 'ask'],
  ['unknown-outside', ['gate', '-C', outside, 'future-command'], 'ask', 'ask', 'ask'],
  ['lease-outside', ['gate', '-C', outside, 'push', 'origin', 'feature-x', '--force-with-lease', lease], 'ask', 'ask', 'deny'],
  ['push-current', ['gate', '-C', '.', 'push', 'origin', 'main'], 'allow', 'allow', 'ask'],
  ['lease-current', ['gate', '-C', '.', 'push', `--force-with-lease=${lease}`, 'origin', 'main'], 'ask', 'ask', 'deny'],
  ['amend-current', ['gate', '-C', '.', 'commit', '--amend', '-m', 'Fix'], 'allow', 'allow', 'ask'],
  // `-C` after the operation is commit's reuse-message and switch's force-create.
  ['commit-reuse-message', ['gate', 'commit', '-C', 'HEAD'], 'allow', 'allow', 'allow'],
  ['switch-force-create', ['gate', 'switch', '-C', 'feature', 'main'], 'allow', 'allow', 'allow'],
];

export const gateShortProjectCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => cli.map(([name, argv, ...decisions]) => ({
    name: `cli-short-project-${name}-${profile}`, profile, argv, expected: decisions[index],
  }))),
};
