import {findEntry} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';

// Only a literal q can establish scope. No quotes, parentheses, arbitrary
// escapes, extra q, or qualifiers that can add a repository to the search.
const space = String.raw`(?:\+|%20)+`;
const colon = '(?::|%3[Aa])';
const param = '(?:(?:page|per_page)=[0-9]+|sort=[a-z_-]+|order=(?:asc|desc))';
const filters = ['in', 'is', 'type', 'state', 'label', 'author', 'assignee', 'mentions', 'commenter', 'involves',
  'milestone', 'draft', 'review', 'reviewed-by', 'review-requested', 'head', 'base', 'created', 'updated', 'merged',
  'closed', 'language', 'path', 'filename', 'extension', 'size', 'fork', 'hash', 'tree', 'parent', 'committer',
  'author-name', 'author-email', 'author-date', 'committer-name', 'committer-email', 'committer-date', 'merge'];
// Exclude exactly OR and NOT, including at either end of the query.
const chars = (capitals = 'A-Z') => `[a-z${capitals}0-9_./~-]`;
const rest = chars() + '*';
const word = `(?:${chars('A-MP-Z')}${rest}|O(?:${chars('A-QS-Z')}${rest}|R${chars()}+)?|N(?:${chars('A-NP-Z')}${rest}|O(?:${chars('A-SU-Z')}${rest}|T${chars()}+)?)?)`;
const term = `(?:${word}|-?(?:${filters.join('|')})${colon}[a-zA-Z0-9_./,@~-]+)`;

// Each repetition consumes one complete repo qualifier and ends at either
// a word boundary or the end of the query. The list is escaped once by
// Shield and can match a different listed repository in each repetition.
export function allowApiSearch(pack) {
  const read = findEntry(pack.preconditions, 'cli-api-target-read-list');
  const branch = structuredClone(read.requires_any.at(-1));
  branch.arguments.operands.match = {regex: [
    `/?search/(?:code|issues|commits)[?](?:${param}&)*q=(?:${term}${space})*(?:repo${colon}(?i-u:`,
    {setting: 'repository'},
    `)(?:${space}${term})*(?:${space}|(?:&${param})*$))+`,
  ]};
  const check = findEntry(pack.preconditions, 'cli-api-account-read');
  check.requires_any.push(branch);
  check.on_unmet.message = 'This request may read across repositories. For code, issue or commit searches, put repo:OWNER/NAME for each listed repository directly in the q parameter of a GET.';
  pack.capabilities.push('setting-regex-parts-v1');
}

const settings = {repository: ['acme/web', 'acme/lib.js']};
const search = 'search/code?q=discard+repo:acme/web';
const rows = [
  ['code', [search, '--jq', '.items[].path'], 'allow'],
  ['issues', ['-X', 'GET', '/search/issues?q=repo:Acme/Web+is:open+bug'], 'allow'],
  ['commits', ['search/commits?q=fix%20repo:acme/lib.js+author:acme', '--method=GET'], 'allow'],
  ['several', ['search/issues?q=repo:acme/web+crash+repo:acme/lib.js&per_page=50', '--paginate'], 'allow'],
  ['params', ['search/code?per_page=10&q=foo+language:rust+repo:acme/web+path:src'], 'allow'],
  ['accept', [search, '-H', 'Accept: application/vnd.github.text-match+json'], 'allow'],
  ['repository-only', ['search/issues?q=repo:acme/web'], 'allow'],
  ['dot', ['search/code?q=repo:acme/libxjs'], 'ask'],
  ['longer', [search + '-other'], 'ask'],
  ['unlisted', ['search/commits?q=foo+repo:other/app'], 'ask'],
  ['second', [search + '+repo:other/app'], 'ask'],
  ['first', ['search/issues?q=repo:other/app+repo:acme/web'], 'ask'],
  ['no-repo', ['search/code?q=foo'], 'ask'],
  ['negative', ['search/issues?q=-repo:acme/web'], 'ask'],
  ['organisation', [search + '+org:other'], 'ask'],
  ['user', [search + '+user:other'], 'ask'],
  ['or', [search + '+OR+word'], 'ask'],
  ['not', ['search/issues?q=NOT+repo:acme/web'], 'ask'],
  ['encoded', [search + '%20%4fR%20other'], 'ask'],
  ['duplicate', [search + '&q=other'], 'ask'],
  ['quoted', ['search/code?q="repo:acme/web"'], 'ask'],
  ['nested', ['search/issues?q=(repo:acme/web)+OR+test'], 'ask'],
  ['other-endpoint', ['search/repositories?q=repo:acme/web'], 'ask'],
  ['field', ['-X', 'GET', 'search/code', '-f', 'q=discard repo:acme/web'], 'ask'],
  ['additional-field', ['-X', 'GET', search, '-f', 'q=other'], 'ask'],
  ['file', ['-X', 'GET', 'search/code', '-F', 'q=@README.md'], 'ask'],
  ['post', [search, '-X', 'POST'], 'ask'],
  ['unscoped', ['search/code?q=discard'], 'allow', {}],
  ['all-reads', ['search/issues?q=bug'], 'allow', {...settings, read_all_repositories: true}],
];

export const searchCases = [
  ...rows.flatMap(([name, args, expected, scope = settings]) => [
    {name: 'search-api-' + name, argv: ['gh', 'api', ...args], settings: scope, expected},
    {name: 'search-api-' + name + '-shell', ...shell('gh api ' + args.map(arg => `'${arg}'`).join(' ')), settings: scope, expected},
  ]),
  {name: 'search-api-variable', ...shell('gh api "search/code?q=$QUERY"'), settings, expected: 'ask'},
];
