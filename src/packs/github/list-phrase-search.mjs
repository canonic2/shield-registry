import {findEntry} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';

// Filters that only narrow a search. repo:, org:, user:, owner: and enterprise: don't.
const filters = ['in', 'is', 'state', 'type', 'label', 'milestone', 'no', 'author', 'assignee', 'mentions', 'commenter', 'involves',
  'linked', 'draft', 'review', 'reviewed-by', 'review-requested', 'head', 'base', 'reason', 'created', 'updated', 'closed', 'merged',
  'comments', 'reactions', 'interactions'];

// #171. Balanced double-quoted phrases of simple words (one or more adjacent
// phrases), optionally beside plain words and safe filters such as in:title.
// Excludes colons, quotes, backslashes, parentheses, control chars and OR/AND/NOT.
export function phraseSearch() {
  const without = capitals => String.raw`[!#-'*-9${capitals}\[\]-~À-ɏ]`;
  const rest = `${without(';-Z')}*`, more = `${without(';-Z')}+`;
  const first = String.raw`[!#-'*-,./0-9;-@B-MP-Z\[\]-~À-ɏ]`;
  const word = `(?:${first}${rest}|O(?:${without(';-QS-Z')}${rest}|R${more})?|A(?:${without(';-MO-Z')}${rest}|N(?:${without(';-CE-Z')}${rest}|D${more})?)?`
    + `|N(?:${without(';-NP-Z')}${rest}|O(?:${without(';-SU-Z')}${rest}|T${more})?)?)`;
  const phrase = `"${word}(?: +${word})*"`;
  const term = `(?:${phrase}|-?(?:${word}|(?:${filters.join('|')}):${more}))`;
  const search = `(?:${term}(?: +|$))+`;
  if (search.length > 4096) throw Error(`Phrase search pattern exceeds Shield's limit: ${search.length}`);
  return search;
}

const advice = 'Use plain words, balanced double-quoted phrases of simple words, filters such as in:title, or OR, AND and NOT in parentheses without quotes, such as "(crash OR panic) in:title". Leave out repo:, org:, user: and owner:, escaped or unmatched quotes, and nested parentheses.';

export function allowListPhrases(pack) {
  const gate = findEntry(pack.preconditions, 'cli-list-search');
  const branch = structuredClone(gate.requires_any[0]);
  for (const option of branch.arguments.values) option.match = regex(phraseSearch());
  gate.requires_any.push(branch);
  gate.on_unmet.message = advice;
}

const settings = {repository: ['acme/app']};
const list = (search, {command = 'issue', option = '--search', repo = 'acme/app'} = {}) =>
  ['gh', command, 'list', ...(repo ? ['--repo', repo] : []), '--state', 'all',
    ...(option.endsWith('=') ? [`${option}${search}`] : [option, search])];
const rows = [
  ['single-title', list('"Example Project" in:title'), 'allow'],
  ['single-only', list('"Example Project"'), 'allow'],
  ['single-word', list('"Example"'), 'allow'],
  ['two-phrases', list('"Example Project" "second phrase" in:title'), 'allow'],
  ['three-phrases', list('"Example Project" "second phrase" "third phrase" in:title'), 'allow'],
  ['leading-filter', list('in:title,body "Example Project" "second phrase"'), 'allow'],
  ['mixed-terms', list('is:open "Example Project" crash -label:wontfix'), 'allow'],
  ['short-option', list('"Example Project" in:title', {option: '-S'}), 'allow'],
  ['attached-option', list('"Example Project" in:title', {option: '--search='}), 'allow'],
  ['pull-requests', list('"Example Project" "second phrase" in:title', {command: 'pr'}), 'allow'],
  ['single-letters', list('"A Project" "O Auth" "N Grams" "Order and Note"'), 'allow'],
  ['unlisted-repo', list('"Example Project" in:title', {repo: 'other/app'}), 'deny'],
  ['missing-repo', list('"Example Project" in:title', {repo: ''}), 'deny'],
  ['repo-outside', list('"Example Project" repo:other/app'), 'deny'],
  ['repo-inside', list('"repo:other/app" in:title'), 'deny'],
  ['org-outside', list('"Example Project" org:other'), 'deny'],
  ['org-inside', list('"org:other" in:title'), 'deny'],
  ['user-outside', list('"Example Project" user:other'), 'deny'],
  ['owner-outside', list('"Example Project" owner:other'), 'deny'],
  ['unknown-filter', list('"Example Project" acme:other'), 'deny'],
  ['unmatched', list('"Example Project in:title'), 'deny'],
  ['unmatched-second', list('"Example Project" "second phrase in:title'), 'deny'],
  ['escaped-quote', list('"Example \\"Project\\"" in:title'), 'deny'],
  ['backslash', list('"Example \\Project" in:title'), 'deny'],
  ['empty-quotes', list('"" in:title'), 'deny'],
  ['or-between', list('"Example Project" OR "Other Project"'), 'deny'],
  ['and-between', list('"Example Project" AND crash'), 'deny'],
  ['not-before', list('NOT "Example Project"'), 'deny'],
  ['or-inside', list('"Example OR Project" in:title'), 'deny'],
  ['grouped-quote', list('("Example Project" OR panic)'), 'deny'],
  ['beside-group', list('"Example Project" (crash OR panic)'), 'deny'],
  ['closing-in-quote', list('"Example) OR (Project"'), 'deny'],
  ['no-space-between', list('"Example Project""Second Phrase"'), 'deny'],
  ['second-search-bad', [...list('"Example Project" in:title'), '--search', 'repo:other/app'], 'deny'],
  ['unscoped', list('"Example Project" in:title'), 'allow', {}],
];

export const phraseCases = rows.flatMap(([name, argv, expected, scope = settings]) => [
  {name: `list-phrase-${name}`, argv, settings: scope, expected},
  {name: `list-phrase-${name}-shell`, ...shell(argv.map(word => /[\s"\\()]/.test(word) ? `'${word}'` : word).join(' ')), settings: scope, expected},
]);
