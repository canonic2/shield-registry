const rows = [
  ['stdin', ['yarn', 'commitlint'], ['allow', 'allow', 'ask']],
  ['implicit', ['yarn', 'commitlint', '--edit'], ['ask', 'ask', 'ask']],
  ['empty', ['commitlint', '--edit='], ['ask', 'ask', 'ask']],
  ['relative', ['pnpm', 'commitlint', '-e', 'message.txt'], ['ask', 'ask', 'ask']],
  ['outside', ['yarn', 'commitlint', '--edit', '/outside/message.txt'], ['ask', 'ask', 'ask']],
  ['env', ['commitlint', '-e', '$GIT_PARAMS'], ['ask', 'ask', 'ask']],
];

export const nodeCommitlintEditCases = rows.flatMap(([name, argv, decisions]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({
    name: `commitlint-edit-${name}-${profile}`, argv, profile, expected: decisions[index],
  })));
