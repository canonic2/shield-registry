const read = ['allow', 'allow', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const repo = ['-R', 'acme/widgets'];
const rows = [
  ['colon', ['label', 'list', ...repo, '--search', 'claim:issue-173', '--json', 'name,description'], read],
  ['short', ['label', 'list', '-S', 'status: ready', '--repo=acme/widgets'], read],
  ['plain', ['label', 'list', ...repo, '--search', 'needs triage'], read],
  ['missing-repo', ['label', 'list', '--search', 'claim:issue-173'], deny],
  ['other-repo', ['label', 'list', '-R', 'acme/other', '--search', 'claim:issue-173'], deny],
  ['extra-operand', ['label', 'list', ...repo, '--search', 'claim:issue-173', 'extra'], deny],
  ['issue-qualifier', ['issue', 'list', ...repo, '--search', 'repo:acme/other'], deny],
  ['pr-qualifier', ['pr', 'list', ...repo, '-S', 'repo:acme/other'], deny],
];

export const githubLabelSearchCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => rows.map(([name, args, decisions]) => ({
    name: `label-search-${name}-${profile}`, profile, argv: ['gh', ...args],
    variables: {repository: ['acme/widgets']}, expected: decisions[index],
  }))),
};
