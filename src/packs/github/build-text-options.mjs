// GitHub 0.11.33, issues #147, #157, #171, #176 and #177. When skipping unknown
// options Shield still checks for known short options in a cluster. In a
// separate body like "- Read this", the R made both repository checks fail to
// parse the command.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {allowApiSearch, searchCases} from './scoped-api-search.mjs';
import {allowListPhrases, phraseCases} from './list-phrase-search.mjs';
import {addGraphqlFileGuidance, graphqlFileCases, graphqlFileRules} from './graphql-file-guidance.mjs';

export const previous = packDirectory('github', '0.11.32');
export const version = '0.11.33';
export const directory = packDirectory('github', version);
const namedStdin = 'actionlint-named-stdin';

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  checkTextOptions(pack.preconditions);
  allowApiSearch(pack);
  allowListPhrases(pack);
  addGraphqlFileGuidance(pack);
  // The separate name is the only new operand. Check it just like a
  // workflow path, without accepting other values for checker programs.
  const lint = structuredClone(findEntry(pack.rules, 'actionlint-check'));
  lint.id = namedStdin;
  lint.conditions.arguments = {kind: 'sequence',
    prefix: ['-stdin-filename', regex('[^-\\r\\n][^\\r\\n]*'), '-'], rest: {kind: 'none'}};
  // The final literal '-' means stdin and must not be resolved as a file.
  pack.capabilities.push('argument-path-indices-v1');
  lint.requirements.argument_paths = {
    grammar: {kind: 'options', prefix: ['-stdin-filename'], flags: [], values: [], operands: true},
    operand_indices: [0], operands: lint.requirements.argument_paths.operands,
  };
  lint.reason = 'Lint standard input with a workflow name in an approved folder.';
  pack.rules.push(lint);
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'gh').rule_ids.push(...graphqlFileRules);
  index.commands.find(command => command.name === 'actionlint').rule_ids.push(namedStdin);
  return JSON.stringify(index, null, 2) + '\n';
}

function checkTextOptions(gates) {
  const listed = findEntry(gates, 'cli-repository');
  const required = findEntry(gates, 'cli-repository-required');
  const repos = [...listed.requires_any[0].arguments.values];
  // Parse text identically when detecting, validating and requiring -R.
  // Otherwise a bullet can hide an unlisted repository from the first gate.
  for (const check of [listed.conditions, listed.requires_any[0], required.requires_any[0]])
    check.arguments.values.push('--body', '--title', '--subject', '--notes');
  // Declaring -b and -t for every command makes even -D/etc or -Fnotes=...
  // look like clusters containing -t. Limit the extra parse to text commands.
  // The general gate may not have parsed these words, so verify each repository
  // here too, using the same case-insensitive setting.
  const short = structuredClone(listed.requires_any[0]);
  const verbs = {one_of: ['create', 'edit', 'comment', 'review', 'merge']};
  const prefix = [{one_of: ['issue', 'pr']}, verbs];
  const leading = {flags: [], values: repos, interleaved: true};
  Object.assign(short.arguments, {prefix, leading});
  short.arguments.values.push('-b', '-t', '-F');
  listed.requires_any.push(short);
  required.requires_any.push(short);

  // Require the short-option parse for -b and -t. The general parse alone
  // could take a separate value for -R, or miss a repository before the
  // command. Keep the PR URL alternative and validate explicit repos there.
  const url = structuredClone(required.requires_any[2].arguments);
  url.prefix = ['pr', verbs];
  url.leading = leading;
  url.values = url.values.map(value => repos.find(option => option.name === value) ?? value);
  gates.push({
    id: 'cli-repository-text', when: required.when,
    conditions: {...required.conditions, arguments: {kind: 'prefix', values: prefix,
      leading: {flags: [], values: ['-R', '--repo'], interleaved: true}}},
    requires_any: [
      {arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: {regex: '(?s)-[bt].*'}}}}},
      short, {arguments: url},
    ],
    on_unmet: required.on_unmet,
  });
}

const settings = {repository: ['acme/app']};
const create = ['gh', 'pr', 'create'];
const comment = ['gh', 'issue', 'comment', '1'];
const body = ['--body', '- Read this\n- Second bullet'];
const rows = [
  ['short-repo', [...create, '-R', 'acme/app', '--base', 'develop', '--head', 'feat-branch', '--title', 'feat: Example', ...body], 'allow'],
  ['long-repo', [...create, '--repo', 'acme/app', '--title', 'x', ...body], 'allow'],
  ['after', [...create, ...body, '-R', 'Acme/App'], 'allow'],
  ['before', ['gh', '-R', 'acme/app', 'pr', 'create', ...body], 'allow'],
  ['short-text', [...create, '-t', '- Review', '-b', '- Read', '--repo=acme/app'], 'allow'],
  ['title', [...create, '-Racme/app', '--title', '- Review', '--body', '- read'], 'allow'],
  ['attached', [...create, '-R', 'acme/app', '--body=- Read'], 'allow'],
  ['comment', [...comment, '-R', 'acme/app', ...body], 'allow'],
  ['looks-like-repo', [...comment, '--body', '--repo=other/app', '-R', 'acme/app'], 'allow'],
  ['missing', [...create, ...body], 'deny'],
  ['body-only', [...create, '--body', '-Racme/app'], 'deny'],
  ['title-only', [...create, '--title', '--repo=acme/app'], 'deny'],
  ['unlisted', [...create, '--repo', 'other/app', ...body], 'deny'],
  ['unlisted-first', ['gh', '-R', 'other/app', 'pr', 'create', ...body], 'deny'],
  ['unlisted-after', [...comment, ...body, '-R', 'other/app'], 'deny'],
  ['second-repo', [...create, '-R', 'acme/app', ...body, '--repo=other/app'], 'deny'],
  ['first-repo', [...create, '-Rother/app', ...body, '--repo=acme/app'], 'deny'],
  ['unlisted-url', ['gh', 'pr', 'comment', 'https://github.com/other/app/pull/1', '-R', 'acme/app', ...body], 'deny'],
  ['short-unlisted', [...create, '-b', '- Read', '-R', 'other/app'], 'deny'],
  ['short-only', [...create, '-b', '-Racme/app'], 'deny'],
  ['short-only-title', [...create, '-t', '--repo=acme/app'], 'deny'],
  ['short-leading-unlisted', ['gh', '-R', 'other/app', 'pr', 'create', '-b', '- Read'], 'deny'],
  ['short-attached-unlisted', ['gh', '-R', 'other/app', 'pr', 'create', '-b- Read'], 'deny'],
  ['short-leading', ['gh', '-R', 'acme/app', 'pr', 'create', '-b', '- Read'], 'allow'],
  ['short-interleaved', ['gh', 'pr', '-R', 'acme/app', 'create', '-b', '- Read'], 'allow'],
  ['short-literal', [...create, '-R', 'acme/app', '-b', '-Rother/app'], 'allow'],
  ['short-url', ['gh', 'pr', 'comment', 'https://github.com/acme/app/pull/1', '-b', '- Read'], 'allow'],
  ['short-url-unlisted', ['gh', 'pr', 'comment', 'https://github.com/other/app/pull/1', '-b', '- Read'], 'deny'],
  ['notes', ['gh', 'release', 'create', 'v1', '-R', 'acme/app', '--notes', '- Release'], 'allow'],
  ['subject', ['gh', 'pr', 'merge', '1', '-R', 'acme/app', '--subject', '- Review'], 'allow'],
  ['review', ['gh', 'pr', 'review', '1', '-R', 'acme/app', '--approve', ...body], 'ask', {pull_request_reviews: 'ask'}],
];
export const cases = {schema_version: 2, cases: rows.flatMap(([name, argv, expected, extra]) => [
  {name: `text-${name}`, argv, settings: {...settings, ...extra}, expected},
  {name: `text-${name}-shell`, ...shell(argv.map(word => /\s/.test(word) ? `'${word}'` : word).join(' ')), settings: {...settings, ...extra}, expected},
]).concat(searchCases, phraseCases, graphqlFileCases, [
  ['workflow', ['-'], 'allow'],
  ['outside', ['-'], 'ask', '/outside/workflow.yml'],
  ['protected', ['-'], 'ask', '.git/config'],
  ['checker', ['-shellcheck=./checker', '-'], 'ask'],
  ['python', ['-pyflakes', './checker', '-'], 'ask'],
  ['config', ['-config-file', '/outside/config', '-'], 'ask'],
].map(([name, args, expected, file = '.github/workflows/ci.yml']) => ({
  name: 'named-stdin-' + name, argv: ['actionlint', '-stdin-filename', file, ...args], expected,
})))};

const allowedDenials = ['scoped-search-quoted-recommended', 'search-words-quotes-recommended'];
export const caseFiles = async () => {
  const missing = new Set(allowedDenials);
  const retained = (await retainedCases(previous, ['actionlint-stdin-named-separate-recommended'])).map(document => ({
    ...document,
    cases: document.cases.map(row => {
      if (!allowedDenials.includes(row.name)) return row;
      if (row.expected !== 'deny') throw Error(`${row.name} was not denied before`);
      missing.delete(row.name);
      return {...row, expected: 'allow'};
    }),
  }));
  if (missing.size) throw Error(`The previous fixtures have no ${[...missing].join(', ')}`);
  return [...retained, cases].map((document, index) => [caseFileName(index), document]);
};

export const guide = () => `# canonic/github ${version}

With a \`repository\` list, pull request and issue text may start with a dash.
For example, \`gh pr create -R acme/app --title 'Docs' --body '- Read this'\`
uses \`acme/app\`. The same check applies to \`--repo\` and to issue comments.

Text in \`--body\`, \`-b\`, \`--title\`, \`-t\`, \`--subject\` and \`--notes\` cannot
supply a missing repository or hide one outside the list.

## Searching listed repositories

With a \`repository\` list, use a plain GET and put the complete query in
the endpoint. This pack requires Shield's \`setting-regex-parts-v1\` capability.

\`\`\`sh
gh api 'search/code?q=discard+repo:acme/app' --jq '.items[].path'
gh api 'search/issues?q=repo:acme/app+is:open'
\`\`\`

Searches of code, issues and commits can include several \`repo:\` terms.
Each must name a listed repository. Use \`+\` or \`%20\` between plain terms.
Queries with fields, files, quotes, \`OR\`, \`NOT\`, \`org:\`, \`user:\` or
unrecognized syntax still ask.

With a \`repository\` list, \`gh issue list\` and \`gh pr list\` also accept one or
more balanced double-quoted phrases of simple words in \`--search\` / \`-S\`,
alongside plain words and safe filters such as \`in:title\`:

\`\`\`sh
gh issue list --repo acme/app --state all --search '"Example Project" in:title'
gh issue list --repo acme/app --state all --search '"Example Project" "second phrase" in:title'
\`\`\`

Scope qualifiers, escaped or unmatched quotes, boolean operators outside
parentheses and quoted expressions combined with parentheses stay refused.

## GraphQL queries from files

When \`gh api graphql\` reads a query from a file with \`--input\` or \`@file\`,
Shield cannot inspect the query contents and keeps the request at Ask. The
review now explains why and offers the inline \`gh api graphql -f query='...'\`
form that Shield can verify.

## Linting a workflow from standard input

Use \`git show HEAD:.github/workflows/ci.yml | actionlint -stdin-filename .github/workflows/ci.yml -\`
to show the workflow name in diagnostics. The separate name must be in an
approved readable folder. Custom checker programs still need review.

Other decisions follow [0.11.32](../0.11.32/README.md).

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-text-options.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), guide: guide(), commands: await commandIndex(),
});
