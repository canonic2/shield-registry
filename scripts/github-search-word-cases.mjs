// Independent expected decisions for GitHub 0.11.19 (issue #60). Each request
// carries a quoted --jq expression, as reported, so the plain-word check of the
// list option branch decides the search value. Lowercase not/and are plain
// words; uppercase AND/NOT, the word or in any case, qualifiers, parentheses and
// quotes are refused.
const routine = ['allow', 'allow', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const jq = '.[] | "#\\(.number) \\(.state) \\(.title)"';
const list = (search, command = 'issue', option = '--search') => [command, 'list', '-R', 'acme/widgets', '--state', 'all',
  '--limit', '30', option, search, '--json', 'number,title,state', '--jq', jq];

export const searchWordRows = [
  ['lowercase-not', list('required check could not be completed'), routine],
  ['lowercase-and', list('build and deploy'), routine],
  ['capitalized-not', list('Not reproducible on main'), routine],
  ['mixed-case-and', list('lint And format'), routine],
  ['short-option', list('could not be completed', 'issue', '-S'), routine],
  ['pr-list', list('does not compile', 'pr'), routine],
  ['longer-words', list('NOTE android order notice'), routine],
  ['three-letter-words', list('nor NOR ant'), routine],
  ['uppercase-not', list('flaky NOT windows'), deny],
  ['uppercase-and', list('flaky AND windows'), deny],
  ['lowercase-or', list('linux or windows'), deny],
  ['capitalized-or', list('linux Or windows'), deny],
  ['uppercase-or', list('linux OR windows'), deny],
  ['qualifier', list('could not be completed repo:acme/other'), deny],
  ['parentheses', list('not (flaky)'), deny],
  ['quotes', list('"could not be completed"'), deny],
  ['unlisted-repository', ['issue', 'list', '-R', 'acme/other', '--search', 'could not be completed', '--json', 'number', '--jq', jq], deny],
];

export const githubSearchWordCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => searchWordRows.map(([name, args, decisions]) => ({
    name: `search-words-${name}-${profile}`, profile, argv: ['gh', ...args],
    variables: {repository: ['acme/widgets']}, expected: decisions[index],
  }))),
};
