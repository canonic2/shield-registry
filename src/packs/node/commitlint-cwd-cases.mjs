// Independent expected decisions for Node 0.6.10 (issue #65) that don't depend
// on the files present. Allowed forms need a real project and are checked in
// scripts/node-commitlint-cwd.test.mjs.
const review = ['ask', 'ask', 'ask'];

export const nodeCommitlintCwdRows = [
  // The reported request: Commitlint resolves the relative configuration
  // against the folder, which Shield cannot follow.
  ['reported-relative-config', ['yarn', 'commitlint', '--cwd', 'packages/example', '--config', '../../commitlint.config.mjs',
    '--print-config'], review],
  ['relative-config-short', ['commitlint', '-d', 'packages/example', '-g', 'commitlint.config.mjs'], review],
  ['relative-edit', ['yarn', 'commitlint', '--cwd', 'packages/example', '--edit', 'commit-msg.txt'], review],
  ['bare-edit', ['yarn', 'commitlint', '--cwd', 'packages/example', '--edit'], review],
  ['parent-folder', ['yarn', 'commitlint', '--cwd', '..', '--from', 'HEAD~1'], review],
  ['outside-folder', ['pnpm', 'commitlint', '--cwd', '/outside/repository', '--from', 'HEAD~1'], review],
  ['git-folder', ['commitlint', '--cwd', '.git', '--from', 'HEAD~1'], review],
  ['shield-folder', ['commitlint', '-d', '.shield', '--from', 'HEAD~1'], review],
  ['glob-folder', ['commitlint', '--cwd', 'packages/*', '--from', 'HEAD~1'], review],
  // Unexpanded variables, command substitution and `~` are not literal folders.
  ['variable-folder', ['commitlint', '--cwd', '$HOME', '--from', 'HEAD~1'], review],
  ['command-folder', ['commitlint', '--cwd', '`pwd`', '--from', 'HEAD~1'], review],
  ['home-folder', ['commitlint', '--cwd', '~/repository', '--from', 'HEAD~1'], review],
  ['empty-folder', ['commitlint', '--cwd=', '--from', 'HEAD~1'], review],
  ['repeated-folder', ['commitlint', '--cwd', 'packages/example', '--cwd', 'packages/other'], review],
  ['both-folder-forms', ['commitlint', '--cwd', 'packages/example', '-d', 'packages/other'], review],
  ['attached-short-folder', ['commitlint', '-dpackages/example', '--from', 'HEAD~1'], review],
  ['folder-with-env', ['yarn', 'commitlint', '--cwd', 'packages/example', '--env', 'GIT_PARAMS'], review],
  ['folder-with-extends', ['yarn', 'commitlint', '--cwd', 'packages/example', '--extends', '@acme/commitlint-config'], review],
  ['folder-with-git-log-args', ['commitlint', '--cwd', 'packages/example', '--git-log-args', '--all'], review],
  ['folder-with-format', ['commitlint', '--cwd', 'packages/example', '--format', './formatter.mjs'], review],
  ['folder-with-operand', ['commitlint', '--cwd', 'packages/example', 'message.txt'], review],
  ['folder-with-delimiter', ['commitlint', '--cwd', 'packages/example', '--', '--edit'], review],
  ['folder-with-print-format', ['commitlint', '--cwd', 'packages/example', '--print-config', 'json'], review],
];

export const nodeCommitlintCwdCases = {
  schema_version: 1,
  cases: nodeCommitlintCwdRows.flatMap(([name, argv, decisions]) => ['loose', 'recommended', 'strict'].map((profile, index) => ({
    name: `commitlint-cwd-${name}-${profile}`, profile, argv, expected: decisions[index],
  }))),
};
