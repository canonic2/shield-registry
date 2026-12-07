// Independent expected decisions for GitHub 0.11.20 (issue #62). A scoped list
// search may combine plain words with qualifiers that only filter the listed
// repository's issues and pull requests. Qualifiers that select a repository or
// owner, unknown or capitalized names, quoted values and operators are refused.
// Requests carry --limit and --json like the reports; the list option branch
// decides because the token branch refuses any colon.
const routine = ['allow', 'allow', 'allow'];
const deny = ['deny', 'deny', 'deny'];
const list = (search, command = 'issue') => [command, 'list', '-R', 'acme/widgets', '--state', 'all',
  '--limit', '200', '--search', search, '--json', 'number,title'];

export const searchQualifierRows = [
  // The three reported searches.
  ['labels', list('label:P0,P1'), routine],
  ['body', list('327 in:body', 'pr'), routine],
  ['title', list('Hub in:title'), routine],
  ['negated-label', list('crash -label:wontfix'), routine],
  ['in-list', list('timeout in:title,body'), routine],
  ['state-and-is', list('is:open state:open is:issue'), routine],
  ['people', list('author:@me assignee:octocat mentions:hubot'), routine],
  ['review', list('review:approved reviewed-by:octocat is:merged', 'pr'), routine],
  ['dates', list('created:>=2026-01-01 updated:2026-11-01..2026-12-01'), routine],
  ['missing', list('no:assignee no:milestone'), routine],
  ['with-words', list('required check could not be completed label:bug'), routine],
  // Scope and target qualifiers stay refused.
  ['repository', list('crash repo:acme/other'), deny],
  ['organization', list('crash org:acme'), deny],
  ['user', list('crash user:octocat'), deny],
  ['owner', list('owner:acme crash'), deny],
  ['negated-repository', list('crash -repo:acme/widgets'), deny],
  ['capitalized-name', list('Label:bug'), deny],
  ['uppercase-name', list('REPO:acme/other'), deny],
  ['unknown-qualifier', list('crash language:rust'), deny],
  ['unknown-in-value', list('crash in:readme'), deny],
  ['unknown-is-value', list('is:public'), deny],
  ['nested-colon', list('label:repo:acme/other'), deny],
  ['empty-value', list('label: crash'), deny],
  ['quoted-value', list('label:"good first issue"'), deny],
  ['or', list('label:P0 or label:P1'), deny],
  ['uppercase-or', list('label:P0 OR label:P1'), deny],
  ['grouping', list('(label:P0)'), deny],
];

export const githubSearchQualifierCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => searchQualifierRows.map(([name, args, decisions]) => ({
    name: `search-qualifiers-${name}-${profile}`, profile, argv: ['gh', ...args],
    variables: {repository: ['acme/widgets']}, expected: decisions[index],
  }))),
};
