// GitHub 0.11.32: allow OR, AND and NOT in the search of `gh issue list` and
// `gh pr list` with a repository list, for issue #135.
//
// gh adds `repo:OWNER/REPO` after the search. gh 2.97 puts the search in
// parentheses first, but 2.75 doesn't, so there `sqlite OR sqlite3` searches all
// of GitHub for the first word. Shield can't tell which gh runs. A group
// in the search's own parentheses is combined with `repo:` by AND in both.
// https://github.com/cli/cli/blob/v2.97.0/pkg/search/query.go
// https://github.com/cli/cli/blob/v2.75.0/pkg/search/query.go
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, regex, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('github', '0.11.31');
export const version = '0.11.32';
export const directory = packDirectory('github', version);
export const changedGate = 'cli-list-search';

// Filters that only narrow a search. repo:, org:, user: and similar ones don't.
const filters = ['in', 'is', 'state', 'type', 'label', 'milestone', 'no', 'author', 'assignee', 'mentions', 'commenter', 'involves',
  'linked', 'draft', 'review', 'reviewed-by', 'review-requested', 'head', 'base', 'reason', 'created', 'updated', 'closed', 'merged',
  'comments', 'reactions', 'interactions'];

function groupedSearch() {
  // A word has no colon, quote, parenthesis or backslash, and isn't OR, AND or
  // NOT. Letters go up to Latin Extended-B, which keeps the pattern small.
  const without = capitals => String.raw`[!#-'*-9${capitals}\[\]-~À-ɏ]`;
  const rest = `${without(';-Z')}*`, more = `${without(';-Z')}+`;
  const first = String.raw`[!#-'*-,./0-9;-@B-MP-Z\[\]-~À-ɏ]`;
  const word = `(?:${first}${rest}|O(?:${without(';-QS-Z')}${rest}|R${more})?|A(?:${without(';-MO-Z')}${rest}|N(?:${without(';-CE-Z')}${rest}|D${more})?)?`
    + `|N(?:${without(';-NP-Z')}${rest}|O(?:${without(';-SU-Z')}${rest}|T${more})?)?)`;
  const term = `-?(?:${word}|(?:${filters.join('|')}):${more})`;
  const operator = ' +(?:(?:OR|AND)(?: +NOT)? +|NOT +)?';
  const group = String.raw`\( *(?:NOT +)?${term}(?:${operator}${term})+ *\)`;
  const search = `(?:(?:${term}|${group})(?: +|$))+`;
  if (search.length > 4096) throw Error(`Search pattern exceeds Shield's limit: ${search.length}`);
  return search;
}

const advice = 'Put OR, AND and NOT in parentheses with plain words or filters, such as "(crash OR panic) in:title", or search for each term separately. Without parentheses, some gh versions search other repositories. Leave out repo:, org:, user: and owner:, quotes and nested parentheses.';

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gate = findEntry(pack.preconditions, changedGate);
  const [plain] = gate.requires_any;
  const grouped = structuredClone(plain);
  for (const option of grouped.arguments.values) option.match = regex(groupedSearch());
  gate.requires_any.push(grouped);
  gate.on_unmet.message = advice;
  return pack;
}

export const commandIndex = () => readFile(new URL('commands.json', previous), 'utf8');

const settings = {repository: ['acme/web']};
const list = (search, {command = 'issue', option = '--search ', repository = 'acme/web'} = {}) =>
  `gh ${command} list -R ${repository} --state all ${option}'${search}'`;
const rows = [
  ['two-spellings', list('(sqlite OR sqlite3) in:title,body'), 'allow'],
  ['filter-first', list('is:open (sqlite OR sqlite3)'), 'allow'],
  ['pull-requests', list('(crash OR panic) review:approved', {command: 'pr'}), 'allow'],
  ['short', list('(crash OR panic)', {option: '-S '}), 'allow'],
  ['attached', list('(crash OR panic)', {option: '--search='}), 'allow'],
  ['and', list('(crash AND windows)'), 'allow'],
  ['not', list('(crash NOT windows)'), 'allow'],
  ['and-not', list('(crash AND NOT windows)'), 'allow'],
  ['not-first', list('(NOT crash OR label:bug)'), 'allow'],
  ['filters', list('(label:bug OR label:regression) -label:wontfix created:>2026-01-01'), 'allow'],
  ['two-groups', list('(crash OR panic) (linux OR macos)'), 'allow'],
  ['words-like-operators', list('(ORM OR ANDROID OR NOTE OR NO)'), 'allow'],
  ['plain', list('sqlite in:title,body'), 'allow'],
  // gh 2.75 would search all of GitHub for the first word.
  ['no-group', list('sqlite OR sqlite3 in:title,body'), 'deny'],
  ['no-group-and', list('sqlite AND sqlite3'), 'deny'],
  ['no-group-not', list('sqlite NOT sqlite3'), 'deny'],
  ['beside-group', list('(sqlite OR sqlite3) OR crash'), 'deny'],
  ['between-groups', list('(sqlite OR sqlite3) OR (crash OR panic)'), 'deny'],
  ['repository', list('(crash OR repo:other/project)'), 'deny'],
  ['repository-beside', list('(crash OR panic) repo:other/project'), 'deny'],
  ['repository-listed', list('(crash OR repo:acme/web)'), 'deny'],
  ['repository-negated', list('(crash OR -repo:acme/web)'), 'deny'],
  ['repository-case', list('(crash OR REPO:other/project)'), 'deny'],
  ['repository-in-value', list('(crash OR label:repo:other/project)'), 'deny'],
  ['repository-wide-colon', list('(crash OR repo：other/project)'), 'deny'],
  ['organization', list('(crash OR org:other)'), 'deny'],
  ['user', list('(crash OR user:other)'), 'deny'],
  ['owner', list('(crash OR owner:other)'), 'deny'],
  ['unknown-filter', list('(crash OR acme:other)'), 'deny'],
  // These could close gh's own parentheses, or aren't a complete expression.
  ['closing', list('crash) OR (panic'), 'deny'],
  ['closing-group', list('(crash OR panic) ) OR ( windows'), 'deny'],
  ['unclosed', list('(crash OR panic'), 'deny'],
  ['nested', list('((crash OR panic) AND windows)'), 'deny'],
  ['touching', list('(crash OR panic)OR'), 'deny'],
  ['no-right-side', list('(crash OR)'), 'deny'],
  ['no-left-side', list('(OR crash)'), 'deny'],
  ['two-operators', list('(crash OR AND panic)'), 'deny'],
  ['quoted', list('("crash loop" OR panic)'), 'deny'],
  ['escaped', list('(crash OR panic\\)'), 'deny'],
  ['unlisted', list('(crash OR panic)', {repository: 'other/project'}), 'deny'],
  ['second-search', `${list('(crash OR panic)')} --search 'crash OR panic'`, 'deny'],
  ['first-search', `${list('repo:other/project')} --search '(crash OR panic)'`, 'deny'],
];
/** Independent expected decisions with a repository list. */
export const cases = {schema_version: 2, cases: [
  ...rows.map(([name, command, expected]) => ({name: `grouped-search-${name}`, ...shell(command), settings, expected})),
  ...rows.slice(0, 1).map(([name, , expected]) => ({name: `grouped-search-${name}-direct`,
    argv: ['gh', 'issue', 'list', '-R', 'acme/web', '--search', '(sqlite OR sqlite3) in:title,body'], settings, expected})),
  // Without a list, nothing limits the search.
  ...bothForms([['no-list', 'gh issue list -R acme/web --search sqlite', 'allow']]).map(([name, request, expected]) => ({name: `grouped-search-${name}`, ...request, expected})),
  {name: 'grouped-search-no-list-operators', ...shell(rows.find(([name]) => name === 'no-group')[1]), expected: 'allow'},
]};

export const caseFiles = async () => [...await retainedCases(previous, []), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/github ${version}

With a \`repository\` list, \`gh issue list\` and \`gh pr list\` accept \`OR\`, \`AND\`
and \`NOT\` in \`--search\` when they are in parentheses:

\`\`\`sh
gh issue list -R acme/web --state all --search '(sqlite OR sqlite3) in:title,body'
gh pr list -R acme/web --search '(crash OR panic) -label:wontfix'
\`\`\`

A group holds plain words and filters that narrow the search, such as \`in:\`,
\`label:\` or \`created:\`. The search can have several groups.

These are still refused:

- operators outside parentheses. gh adds the repository after the search, and
  some versions, such as 2.75, don't group the search first. There,
  \`sqlite OR sqlite3\` would search all of GitHub for the first word;
- \`repo:\`, \`org:\`, \`user:\`, \`owner:\` and any filter the pack doesn't know;
- quotes, nested parentheses and incomplete expressions.

The refusal shows the accepted form. Searching for each term separately also
works. Without a \`repository\` list, searches aren't limited.

All other decisions follow [0.11.31](../0.11.31/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-grouped-searches.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
