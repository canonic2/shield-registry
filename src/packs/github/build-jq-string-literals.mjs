// GitHub 0.11.35, issues #194, #200 (#205) and #211:
// - #194: allow `env`, `include`, and `import` inside jq double-quoted string
//   literals and after a dot as field names in `gh` `--jq` / `-q` filters,
//   while continuing to ask when `env`, `$ENV`, `include`, or `import` appear
//   as jq expressions (including inside string interpolation `\(...)`). Go
//   `--template` / `-t` checks stay unchanged.
// - #200 (#205): allow balanced double-quoted phrases of simple words (from
//   #171) inside and beside parenthesized Boolean groups (from #135) in `gh
//   issue list` and `gh pr list` `--search` / `-S` when a `repository` list is
//   set.
// - #211: allow `gh api` `POST` and `DELETE` on `blocked_by` issue dependencies
//   (with literal numeric `issue_id` fields, safe `--jq`/`--template` filters,
//   and `github.com` only), subject to `cli-api-*` repository scope gates.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {addIssueDependencies, issueDependencyCases, issueDependencyRules} from './issue-dependencies.mjs';

export const previous = packDirectory('github', '0.11.34');
export const version = '0.11.35';
export const directory = packDirectory('github', version);

export const oldEnvRegex = '(?s:.*(?:\\benv\\b|\\$ENV\\b|\\binclude\\b|\\bimport\\b).*)';
export const changedGate = 'cli-list-search';
export const nowAllowedDeny = [
  'grouped-search-quoted',
  'list-phrase-grouped-quote',
  'list-phrase-grouped-quote-shell',
  'list-phrase-beside-group',
  'list-phrase-beside-group-shell',
];

// Filters that only narrow a search. repo:, org:, user:, owner: and enterprise: don't.
const searchFilters = [
  'in', 'is', 'state', 'type', 'label', 'milestone', 'no', 'author', 'assignee',
  'mentions', 'commenter', 'involves', 'linked', 'draft', 'review', 'reviewed-by',
  'review-requested', 'head', 'base', 'reason', 'created', 'updated', 'closed',
  'merged', 'comments', 'reactions', 'interactions',
];

// Compact finite-state matcher for #135 + #171 + #200 (<= 4096 UTF-8 bytes):
// A word has no colon, quote, parenthesis, backslash or whitespace, and is not
// OR, AND or NOT. Phrases are balanced double-quoted sequences of words. Terms
// (phrases, plain words, safe filters) can appear standalone or inside flat
// parenthesized Boolean groups.
export function groupedPhraseSearch() {
  const without = capitals => String.raw`[!#-'*-9${capitals}\[\]-~À-ɏ]`;
  const c = without(';-Z');
  const first = String.raw`[!#-'*-,./0-9;-@B-MP-Z\[\]-~À-ɏ]`;
  const word = `(?:(?:${first}|O${without(';-QS-Z')}|A(?:${without(';-MO-Z')}|N${without(';-CE-Z')})`
    + `|N(?:${without(';-NP-Z')}|O${without(';-SU-Z')})|(?:OR|AND|NOT)${c})${c}*|[OAN]|AN|NO)`;
  const phrase = `"${word}(?: +${word})*"`;
  const term = `(?:${phrase}|-?(?:${word}|(?:${searchFilters.join('|')}):${c}+))`;
  const operator = ' +(?:(?:OR|AND)(?: +NOT)? +|NOT +)?';
  const group = String.raw`\( *(?:NOT +)?${term}(?:${operator}${term})+ *\)`;
  const search = `(?:(?:${term}|${group})(?: +|$))+`;
  if (Buffer.byteLength(search) > 4096) {
    throw new Error(`Search pattern exceeds Shield's limit: ${Buffer.byteLength(search)}`);
  }
  return search;
}

export const groupedPhraseAdvice = 'Use plain words, balanced double-quoted phrases of simple words, filters such as in:title, or OR, AND and NOT inside parentheses, such as "(worktree OR \\"read roots\\") in:title". Leave out repo:, org:, user: and owner:, escaped or unmatched quotes, and nested parentheses.';

// Finite-state jq lexical matcher for Rust's linear-time `regex` engine:
// - Double-quoted string literals without interpolation match safely (including
//   escaped quotes and backslashes like `\\.env` and `\\(env)`).
// - String interpolation `\(...\)` allows safe expressions (including one level
//   of balanced `(...)` and nested non-interpolated strings), rejecting `env`,
//   `$ENV`, `include`, `import`, or unbalanced parens inside interpolation.
// - Dot-prefixed field names (`.env`, `.include`, `.import`) match safely.
// - Bare identifiers and `$` variables must match complete word boundaries so
//   `env`, `$ENV`, `include`, and `import` cannot be split across tokens.
const safeIdent = '(?:[A-DF-HJ-Za-df-hj-z_][A-Za-z0-9_]*|e(?:[A-Za-mo-z0-9_][A-Za-z0-9_]*|n(?:[A-Za-uw-z0-9_][A-Za-z0-9_]*|v[A-Za-z0-9_]+)?)?|i(?:[A-Za-lo-z0-9_][A-Za-z0-9_]*|m(?:[A-Za-oq-z0-9_][A-Za-z0-9_]*|p(?:[A-Za-np-z0-9_][A-Za-z0-9_]*|o(?:[A-Za-qs-z0-9_][A-Za-z0-9_]*|r(?:[A-Za-su-z0-9_][A-Za-z0-9_]*|t[A-Za-z0-9_]+)?)?)?)?|n(?:[A-Za-bd-z0-9_][A-Za-z0-9_]*|c(?:[A-Za-km-z0-9_][A-Za-z0-9_]*|l(?:[A-Za-tv-z0-9_][A-Za-z0-9_]*|u(?:[A-Za-ce-z0-9_][A-Za-z0-9_]*|d(?:[A-Za-df-z0-9_][A-Za-z0-9_]*|e[A-Za-z0-9_]+)?)?)?)?)?)?)';
const safeVar = '\\$(?:[A-DF-Za-z_][A-Za-z0-9_]*|E(?:[A-MO-Za-z0-9_][A-Za-z0-9_]*|N(?:[A-UW-Za-z0-9_][A-Za-z0-9_]*|V[A-Za-z0-9_]+)?)?)';
const dotField = '\\.[A-Za-z_][A-Za-z0-9_]*\\b';
const num = '\\b[0-9]+(?:[eE][+-]?[0-9]+)?\\b';
const strNoInterp = '"(?:[^"\\\\]|\\\\[^(])*"';
const atomNoParen = `(?:${strNoInterp}|${dotField}|${safeVar}\\b|\\b${safeIdent}\\b|${num}|[^A-Za-z0-9_$"\\\\()])`;
const interp = `\\\\\\((?:${atomNoParen}|\\((?:${atomNoParen})*\\))*\\)`;
const jqStr = `"(?:[^"\\\\]|\\\\[^(]|${interp})*"`;
export const safeJqRegex = `(?s:(?:${jqStr}|${dotField}|${safeVar}\\b|\\b${safeIdent}\\b|${num}|[^A-Za-z0-9_$"\\\\])*)`;

function rewriteJqSelectors(node) {
  let count = 0;
  if (!node || typeof node !== 'object') return 0;
  if (Array.isArray(node)) {
    for (const item of node) count += rewriteJqSelectors(item);
    return count;
  }
  if ((node.name === '-q' || node.name === '--jq') && node.match?.not?.regex === oldEnvRegex) {
    node.match = {regex: safeJqRegex};
    count += 1;
  }
  for (const value of Object.values(node)) count += rewriteJqSelectors(value);
  return count;
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const replaced = rewriteJqSelectors(pack.rules) + rewriteJqSelectors(pack.preconditions);
  if (replaced === 0) throw new Error('Expected --jq/-q selectors to rewrite');

  const gate = findEntry(pack.preconditions, changedGate);
  const [plain] = gate.requires_any;
  const combined = structuredClone(plain);
  for (const option of combined.arguments.values) option.match = regex(groupedPhraseSearch());
  gate.requires_any = [plain, combined];
  gate.on_unmet.message = groupedPhraseAdvice;

  addIssueDependencies(pack);

  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'gh').rule_ids.push(...issueDependencyRules);
  return JSON.stringify(index, null, 2) + '\n';
}

const scoped = {repository: ['acme/app']};
const jqRows = [
  // Allowed: env / include / import inside string literals or as .field names
  ['api-filename-env', ['api', 'repos/acme/app/commits/main', '--jq', '.files[] | select(.filename | test("config/env.py"))'], 'allow', scoped],
  ['api-filename-env-unscoped', ['api', 'repos/acme/app/commits/main', '--jq', '.files[] | select(.filename | test("config/env.py"))'], 'allow', {}],
  ['api-field-env', ['api', 'repos/acme/app/commits/main', '--jq', '.files[].env'], 'allow', scoped],
  ['api-string-include-import', ['api', 'repos/acme/app/commits/main', '--jq', '.files[] | select(.filename | test("include|import"))'], 'allow', scoped],
  ['api-literal-backslash-paren', ['api', 'repos/acme/app/commits/main', '--jq', '"\\\\(env.HOME)"'], 'allow', scoped],
  ['api-safe-interpolation', ['api', 'repos/acme/app/commits/main', '--jq', '.files[] | "\\(.filename): \\(.env)"'], 'allow', scoped],
  ['pr-view-escaped-dotenv', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '.files[].path | select(test("\\\\.env"))'], 'allow', scoped],
  ['pr-view-escaped-dotenv-short-attached', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '-q.files[].path | select(test("\\\\.env"))'], 'allow', scoped],
  ['pr-view-field-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '.files[].env'], 'allow', scoped],
  ['pr-view-field-include-import', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '{a: .include, b: .import}'], 'allow', scoped],
  ['pr-list-string-env-and-interp', ['pr', 'list', '--repo', 'acme/app', '--json', 'title', '--jq', '.[] | select(.title | contains("include")) | "\\(.title) env"'], 'allow', scoped],
  ['issue-view-quoted-field-env', ['issue', 'view', '1', '--repo', 'acme/app', '--json', 'title', '--jq', '."env"'], 'allow', scoped],
  ['run-view-string-env', ['run', 'view', '123', '--repo', 'acme/app', '--json', 'jobs', '--jq', '.jobs[] | select(.name | test("env"))'], 'allow', scoped],
  // Still Ask: env / $ENV / include / import as expressions (including inside \(...))
  ['api-bare-env', ['api', 'repos/acme/app/commits/main', '--jq', 'env'], 'ask', scoped],
  ['api-dollar-env', ['api', 'repos/acme/app/commits/main', '--jq', '$ENV.GH_TOKEN'], 'ask', scoped],
  ['api-interp-env', ['api', 'repos/acme/app/commits/main', '--jq', '"\\(env.HOME)"'], 'ask', scoped],
  ['api-interp-nested-paren-env', ['api', 'repos/acme/app/commits/main', '--jq', '"\\(foo(1) + env)"'], 'ask', scoped],
  ['api-field-then-bare-env', ['api', 'repos/acme/app/commits/main', '--jq', '.env | env'], 'ask', scoped],
  ['api-include-expr', ['api', 'repos/acme/app/commits/main', '--jq', 'include "x"; .'], 'ask', scoped],
  ['api-import-expr', ['api', 'repos/acme/app/commits/main', '--jq', 'import "x" as x; .'], 'ask', scoped],
  ['pr-view-bare-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', 'env.HOME'], 'ask', scoped],
  ['pr-view-dollar-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '$ENV'], 'ask', scoped],
  ['pr-view-interp-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '"\\(env.GH_TOKEN[0:4])"'], 'ask', scoped],
  ['pr-view-interp-dollar-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '"\\($ENV.GH_TOKEN)"'], 'ask', scoped],
  ['pr-view-interp-nested-paren-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '"\\(foo(1) + env)"'], 'ask', scoped],
  ['pr-view-short-attached-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '-qenv.HOME'], 'ask', scoped],
  ['pr-view-object-value-env', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', '{value:env}'], 'ask', scoped],
  ['pr-view-include-expr', ['pr', 'view', '1', '--repo', 'acme/app', '--json', 'files', '--jq', 'include "x"; .'], 'ask', scoped],
  ['run-view-interp-env', ['run', 'view', '123', '--repo', 'acme/app', '--json', 'jobs', '--jq', '"\\(env.HOME)"'], 'ask', scoped],
];

const listArgs = (search, {command = 'issue', option = '--search', repo = 'acme/app'} = {}) => [
  command, 'list', ...(repo ? ['-R', repo] : []), '--state', 'open',
  ...(option.endsWith('=') ? [`${option}${search}`] : [option, search]),
];

const searchRows = [
  ['word-or-phrase', listArgs('(worktree OR "read roots")'), 'allow', scoped],
  ['two-phrases-in-title', listArgs('("read roots" OR "write roots") in:title'), 'allow', scoped],
  ['phrase-and-not-phrase', listArgs('("read roots" AND NOT "write roots") is:open'), 'allow', scoped],
  ['not-leading-phrase', listArgs('(NOT "read roots" OR label:bug)'), 'allow', scoped],
  ['phrase-beside-group', listArgs('"read roots" (worktree OR workspace)'), 'allow', scoped],
  ['two-groups-with-phrases', listArgs('(worktree OR "read roots") ("write roots" OR sandbox)'), 'allow', scoped],
  ['pr-list-grouped-phrase', listArgs('(worktree OR "read roots") review:approved', {command: 'pr'}), 'allow', scoped],
  ['short-option', listArgs('(worktree OR "read roots")', {option: '-S'}), 'allow', scoped],
  ['attached-option', listArgs('(worktree OR "read roots")', {option: '--search='}), 'allow', scoped],
  ['unscoped', listArgs('(worktree OR "read roots")'), 'allow', {}],
  // Negative boundaries that must remain denied
  ['unparenthesized-word-or-phrase', listArgs('worktree OR "read roots"'), 'deny', scoped],
  ['unparenthesized-phrase-or-phrase', listArgs('"read roots" OR "write roots"'), 'deny', scoped],
  ['unparenthesized-and', listArgs('worktree AND "read roots"'), 'deny', scoped],
  ['unparenthesized-not', listArgs('NOT "read roots"'), 'deny', scoped],
  ['repo-qualifier-in-group', listArgs('("read roots" OR repo:other/app)'), 'deny', scoped],
  ['repo-inside-quoted-group', listArgs('(worktree OR "repo:other/app")'), 'deny', scoped],
  ['org-inside-quoted-group', listArgs('(worktree OR "org:other")'), 'deny', scoped],
  ['user-in-group', listArgs('("read roots" OR user:other)'), 'deny', scoped],
  ['owner-in-group', listArgs('("read roots" OR owner:other)'), 'deny', scoped],
  ['enterprise-in-group', listArgs('("read roots" OR enterprise:other)'), 'deny', scoped],
  ['unknown-filter-in-group', listArgs('("read roots" OR acme:other)'), 'deny', scoped],
  ['unmatched-quote-in-group', listArgs('(worktree OR "read roots)'), 'deny', scoped],
  ['escaped-quote-in-group', listArgs('(worktree OR "read \\"roots\\"")'), 'deny', scoped],
  ['nested-parens-with-phrase', listArgs('((worktree OR "read roots") AND open)'), 'deny', scoped],
  ['empty-quotes-in-group', listArgs('(worktree OR "")'), 'deny', scoped],
  ['empty-group', listArgs('()'), 'deny', scoped],
  ['or-inside-phrase-in-group', listArgs('("read OR roots" OR worktree)'), 'deny', scoped],
  ['unlisted-repo', listArgs('(worktree OR "read roots")', {repo: 'other/app'}), 'deny', scoped],
  ['missing-repo', listArgs('(worktree OR "read roots")', {repo: ''}), 'deny', scoped],
];

const quote = word => (/[\s"'\\|()[\]{}?*$]/.test(word) ? `'${word}'` : word);
const buildCases = (prefix, rows) => rows.flatMap(([name, args, expected, settings]) => {
  const argv = ['gh', ...args];
  const source = argv.map(quote).join(' ');
  const extra = Object.keys(settings).length ? {settings} : {};
  return [
    {name: `${prefix}-${name}`, argv, ...extra, expected},
    {name: `${prefix}-${name}-shell`, ...shell(source), ...extra, expected},
  ];
});

export const cases = {
  schema_version: 2,
  cases: [
    ...buildCases('jq-literals', jqRows),
    ...buildCases('grouped-phrase', searchRows),
    ...issueDependencyCases,
  ],
};

async function retainedWithDeniedAllowed() {
  const missing = new Set(nowAllowedDeny);
  const documents = (await caseDocuments(previous)).map(document => ({
    ...document,
    cases: document.cases.map(row => {
      if (!nowAllowedDeny.includes(row.name)) return row;
      if (row.expected !== 'deny') throw new Error(`${row.name} was not denied before`);
      missing.delete(row.name);
      return {...row, expected: 'allow'};
    }),
  }));
  if (missing.size) throw new Error(`The previous fixtures have no ${[...missing].join(', ')}`);
  return documents;
}

export const caseFiles = async () => [...await retainedWithDeniedAllowed(), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/github ${version}

## \`--jq\` / \`-q\` string literals and field names

\`gh\` \`--jq\` and \`-q\` filters now allow \`env\`, \`include\` and \`import\` when they
appear inside double-quoted jq string literals (such as \`test("config/env.py")\`
or \`test("\\\\.env")\`) or after a dot as field names (\`.env\`, \`.include\`,
\`.import\`).

\`\`\`sh
gh api repos/acme/app/commits/main --jq '.files[] | select(.filename | test("config/env.py"))'
gh pr view 1 --repo acme/app --json files --jq '.files[].path | select(test("\\\\.env"))'
\`\`\`

Using \`env\`, \`$ENV\`, \`include\` or \`import\` as jq expressions — including inside
string interpolation \`\\(...)\` — continues to ask, and \`--template\` / \`-t\`
expression checks remain unchanged.

## Quoted phrases inside parenthesized Boolean searches

With a \`repository\` list configured, \`gh issue list\` and \`gh pr list\` \`--search\`
/ \`-S\` now allow balanced double-quoted phrases of simple words inside and
beside parenthesized Boolean groups:

\`\`\`sh
gh issue list -R acme/app --state open --search '(worktree OR "read roots")'
gh pr list -R acme/app --state open --search '("read roots" OR "write roots") in:title'
\`\`\`

Unparenthesized \`OR\` / \`AND\` / \`NOT\`, scope-changing qualifiers (\`repo:\`,
\`org:\`, \`user:\`, \`owner:\`, \`enterprise:\`) anywhere in the query, unmatched or
escaped quotes, nested parentheses, empty groups, and unlisted or omitted
repositories continue to be denied.

## Issue dependency API writes (\`blocked_by\`)

\`gh api\` now allows adding and removing \`blocked_by\` issue dependencies on
\`github.com\`:

\`\`\`sh
gh api --method POST repos/acme/app/issues/42/dependencies/blocked_by -F issue_id=12345 --jq '.html_url'
gh api --method DELETE repos/acme/app/issues/42/dependencies/blocked_by/12345
\`\`\`

\`POST\` accepts explicit \`-X\` / \`--method POST\` or implicit \`POST\` with a numeric
\`issue_id\` passed via \`-F\` / \`--field\` / \`-f\` / \`--raw-field\`, plus safe
\`--jq\` / \`-q\` and \`--template\` / \`-t\` filters. With a \`repository\` list
configured, unlisted repositories, path traversal and placeholders remain denied
(even when \`read_repositories\` or \`read_all_repositories\` is enabled). Custom
headers, \`--input\`, \`=@\` file uploads, other hosts, arbitrary endpoints and
unsafe output expressions continue to ask.

Other decisions follow [0.11.34](../0.11.34/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-jq-string-literals.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    guide: guide(),
    commands: await commandIndex(),
  });
}

if (isMain(import.meta.url)) await build();
