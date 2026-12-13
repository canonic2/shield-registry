// GitHub 0.11.26 gives routine work in listed repositories a route.
//
// - Issue #93: `gh search code|issues|prs|commits` limited to listed
//   repositories reads them; a search without that limit keeps its refusal.
// - Issue #94: an `Accept` media type on a plain GET selects a response format.
// - Issue #89: label changes, issue transfers between listed repositories and
//   `%20` in a label name.
// - Issue #91: the target repository has its own gate, so its refusal names the
//   repository setting. `unlisted_reads` optionally asks for a narrow GET.
// - Issue #80: the change reasons name the profile that asks.
// - `gh COMMAND VERB --help` prints local usage and needs no repository.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {githubRepositoryMaintenanceCases} from './repository-maintenance-cases.mjs';

export const version = '0.11.26';
export const previous = packDirectory('github', '0.11.25');
export const candidate = packDirectory('github', version);

const reads = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const routine = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const review = {loose: 'ask', recommended: 'ask', strict: 'ask'};
const destructive = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const listed = "a repository listed in the project's GitHub repository setting";
const repoOptions = ['-R', '--repo'];
const scopedRepo = repoOptions.map(name => ({name, match: {var: 'repository'}}));
const leading = values => ({flags: [], values, interleaved: true});
const scopedLeading = leading(scopedRepo);

// The same grammar with every -R value checked, or with -R left to the gates.
const scoped = grammar => ({...grammar, leading: scopedLeading, values: [...grammar.values, ...scopedRepo], require_any: repoOptions});
const open = grammar => ({...grammar, leading: leading(repoOptions), values: [...grammar.values, ...repoOptions]});

// https://cli.github.com/manual/gh_label_create, gh_label_edit and gh_label_delete
const text = {regex: '(?s).+'};
const oneLabel = {match: text, min: 1, max: 1};
const labelDetails = ['-c', '--color', '-d', '--description'];
const labelChange = {kind: 'options', prefix: ['label', {one_of: ['create', 'edit']}], flags: ['-f', '--force'],
  values: labelDetails, operands: oneLabel};
const labelRename = {kind: 'options', prefix: ['label', 'edit'], flags: [],
  values: [...labelDetails, '-n', '--name'], operands: oneLabel};
const labelDelete = {kind: 'options', prefix: ['label', 'delete'], flags: ['--yes'], values: [], operands: oneLabel};

// https://cli.github.com/manual/gh_issue_transfer takes an issue and a
// destination. Each position has its own check, so every order is spelled out.
const number = {regex: '[1-9][0-9]*'};
const repo = {var: 'repository'};
const repoOption = {one_of: repoOptions};
const transfers = [
  ['issue', 'transfer', number, repo, repoOption, repo],
  ['issue', 'transfer', number, repoOption, repo, repo],
  ['issue', 'transfer', repoOption, repo, number, repo],
  [repoOption, repo, 'issue', 'transfer', number, repo],
].map(prefix => ({arguments: {kind: 'sequence', prefix, rest: {kind: 'none'}}}));

// https://cli.github.com/manual/gh_search_code, _issues, _prs and _commits.
// gh adds each -R as `repo:`, and GitHub combines that with other repository or
// owner qualifiers by OR, so nothing else may select a target. An open quote
// could turn the added qualifier into text. --owner is another such target.
export const widensSearch = '(?is:.*\\b(?:repo|org|user|owner|enterprise)\\s*[:：].*)'
  + '|(?s:.*["()\\\\\\p{Cc}\\p{Cf}].*)'
  + '|(?s:(?:.*\\s)?)(?:(?i:or)|AND|NOT)(?s:(?:\\s.*)?)';
const searchTerm = {not: {regex: widensSearch}};
const searchKinds = {one_of: ['code', 'issues', 'prs', 'commits']};
const searchFilters = ['--app', '--assignee', '--author', '--author-date', '--author-email', '--author-name', '--base', '-B',
  '--checks', '--closed', '--commenter', '--comments', '--committer', '--committer-date', '--committer-email',
  '--committer-name', '--created', '--extension', '--filename', '--hash', '--head', '-H', '--interactions', '--involves',
  '--label', '--language', '--match', '--mentions', '--merged-at', '--milestone', '--parent', '--project', '--reactions',
  '--review', '--review-requested', '--reviewed-by', '--search-type', '--size', '--state', '--team-mentions', '--tree',
  '--updated', '--visibility'];
const expressionOptions = ['-q', '--jq', '-t', '--template'];
const search = (repositories, expressions) => ({kind: 'options', prefix: ['search', searchKinds], flags: ['--web', '-w'],
  optional_values: ['--archived', '--draft', '--include-prs', '--locked', '--merge', '--merged', '--no-assignee',
    '--no-label', '--no-milestone', '--no-project'],
  values: [...searchFilters.map(name => ({name, match: searchTerm})), '--json', '--limit', '-L', '--order', '--sort',
    ...expressions, ...repositories],
  operands: {match: searchTerm}, require_any: repoOptions, short_attached: true, short_clusters: true});

const helpGroups = ['issue', 'pr', 'run', 'workflow', 'release', 'label', 'repo', 'search', 'project'];
const help = {kind: 'sequence', prefix: [{one_of: helpGroups}, {regex: '[a-z][a-z-]*'}, {one_of: ['--help', '-h']}], rest: {kind: 'none'}};

// The response format of a GET. https://docs.github.com/en/rest/using-the-rest-api/getting-started-with-the-rest-api#media-types
const acceptHeader = {regex: '(?i:accept): ?application/(?:json|vnd\\.github[A-Za-z0-9.+-]*)'};

// A label name is the last segment, and only a space needs an escape there.
const segment = '\\.*[^./%{}\\\\\\s?#][^/%{}\\\\\\s?#]*';
const labelPath = `repos/${segment}/${segment}/(?:issues/[1-9][0-9]*/)?labels/\\.*(?:%20|[^./%{}\\\\\\s?#])(?:%20|[^/%{}\\\\\\s?#])*`;

const bareEndpoint = {regex: 'repos/[^/]+/[^/]+'};
const ownerAndName = 'repos/[A-Za-z0-9][A-Za-z0-9-]*/[A-Za-z0-9_.-]+';

const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);
function take(list, test, name) {
  const index = list.findIndex(test);
  if (index < 0) throw Error(`GitHub 0.11.25 has no ${name}`);
  return list.splice(index, 1)[0];
}
function replace(text, from, to) {
  if (!text.includes(from)) throw Error(`Guidance changed: ${from}`);
  return text.replace(from, to);
}

export async function githubRepositoryMaintenancePack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gate = id => pack.preconditions.find(item => item.id === id);
  const rule = id => pack.rules.find(item => item.id === id);
  const scope = gate('cli-scope');
  const {executable} = scope.conditions;
  const when = scope.when;
  const argv = grammar => ({domain: 'argv', executable, arguments: grammar});
  const branch = grammar => ({arguments: grammar});
  const deny = message => ({decision: 'deny', message});
  const command = (...values) => ({kind: 'prefix', leading: scopedLeading, values});

  // The general gate holds 16 alternatives. Label, merge, delete and transfer
  // forms move to gates of their own behind two command-name alternatives.
  const grammarOf = (...prefix) => ({arguments: args}) => args?.kind === 'options' && same(args.prefix, prefix);
  const labelList = take(scope.requires_any, grammarOf('label', 'list'), 'label list scope');
  const merge = take(scope.requires_any, grammarOf('pr', 'merge'), 'pr merge scope');
  const issueDelete = take(scope.requires_any, grammarOf('issue', 'delete'), 'issue delete scope');
  const otherTargets = scope.requires_any.at(-1).arguments.rest;
  const labels = command('label', {one_of: ['list', 'create', 'edit', 'delete']});
  scope.requires_any.push(branch(labels), branch(command({one_of: ['issue', 'pr']}, {one_of: ['merge', 'delete', 'transfer']})), branch(help));
  pack.preconditions.push(
    {id: 'cli-label-scope', when, conditions: argv(labels),
      requires_any: [labelList, ...[labelChange, labelRename, labelDelete].map(grammar => branch(scoped(grammar)))],
      on_unmet: deny(`For gh label list, create, edit and delete, name ${listed} with -R or --repo, one label where the command takes one, and the command's own options.`)},
    {id: 'cli-pr-merge-scope', when, conditions: argv(command('pr', 'merge')),
      requires_any: [merge, branch({kind: 'sequence', prefix: ['pr', 'merge'], rest: otherTargets})],
      on_unmet: deny(`For gh pr merge, pass one pull request number and name ${listed} with -R or --repo.`)},
    {id: 'cli-issue-delete-scope', when, conditions: argv(command('issue', 'delete')), requires_any: [issueDelete],
      on_unmet: deny(`For gh issue delete, pass one issue number and name ${listed} with -R or --repo.`)},
    {id: 'cli-issue-transfer-scope', when, conditions: argv(command('issue', 'transfer')), requires_any: transfers,
      on_unmet: deny("Use gh issue transfer NUMBER DESTINATION -R SOURCE, with DESTINATION and SOURCE both listed as OWNER/REPO in the project's GitHub repository setting.")},
  );

  const searches = gate('cli-search-scope');
  searches.requires_any.push(branch(search(scopedRepo, expressionOptions)));
  searches.on_unmet.message = `For gh search code, issues, prs and commits, name ${listed} with -R or --repo; repeat the option for several. Leave out --owner, the qualifiers repo:, org:, user: and owner:, the operators OR, AND and NOT, quotes and parentheses. gh search repos searches public repositories.`;

  // Local usage needs no repository in any of these gates.
  gate('cli-repository-required').requires_any = gate('cli-repository-required').requires_any
    .filter(({arguments: args}) => !(args.kind === 'sequence' && same(args.prefix.slice(0, 2), ['issue', 'edit'])));
  for (const {id, conditions, requires_any} of pack.preconditions) {
    if (conditions.domain !== 'argv' || id === 'cli-output-expression') continue;
    const first = (conditions.arguments.prefix ?? conditions.arguments.values)?.[0];
    if ((first?.one_of ?? [first]).some(word => helpGroups.includes(word))) requires_any.push(branch(help));
  }

  // cli-api-scope checks the request's form and cli-api-target its repository.
  const api = gate('cli-api-scope');
  const path = gate('cli-api-path');
  const rest = api.requires_any.find(({arguments: args}) => args?.kind === 'options');
  const listedPath = structuredClone(rest);
  rest.arguments = {...rest.arguments, operands: {match: {prefix: 'repos/'}, min: 1, max: 1}};
  api.on_unmet.message = 'With the repository setting, use one literal REST endpoint repos/OWNER/REPO/... on github.com, or a supported inline GraphQL request. Other endpoints, hosts and unresolved targets are refused. Plain GETs allow, including with --hostname github.com or an Accept header naming a GitHub media type; REST requests with bodies, other headers or other unreviewed effects require approval.';
  const endpoint = match => ({match, min: 1, max: 1});
  const narrow = match => ({kind: 'options', prefix: ['api'], flags: ['-i', '--include', '--silent', '--verbose'],
    values: [...structuredClone(rule('repository-rest-read-0').conditions.arguments.values.filter(({name}) => expressionOptions.includes(name))),
      {name: '--hostname', match: 'github.com'}], operands: endpoint(match)});
  const repository = gate('cli-api-repository');
  const bare = branch({...rest.arguments, operands: endpoint(bareEndpoint)});
  const unlisted = 'is not in the project\'s GitHub repository setting. Copy a listed OWNER/REPO exactly, including letter case. To use another repository, the user can add it to that setting';
  // Each family is refused, or with unlisted_reads asks for the narrow GET.
  for (const [id, conditions, allowed, read] of [
    ['cli-api-target', path.conditions, [listedPath, bare], {regex: `${ownerAndName}/.+`}],
    ['cli-api-repository', repository.conditions, repository.requires_any, {regex: ownerAndName}],
  ]) {
    const off = [...when, {var: 'unlisted_reads', equals: false}];
    const on = [...when, {var: 'unlisted_reads', equals: true}];
    pack.preconditions = pack.preconditions.filter(item => item.id !== id);
    pack.preconditions.push(
      {id, when: off, conditions, requires_any: allowed,
        on_unmet: deny(`The repository in this gh api endpoint ${unlisted}, or turn on unlisted_reads to review single reads.`)},
      {id: `${id}-unlisted-form`, when: on, conditions, requires_any: [...allowed, branch(narrow(read))],
        on_unmet: deny(`The repository in this gh api endpoint ${unlisted}. Outside it, only a plain GET of one endpoint can be reviewed, without --method, headers, fields, a body or --paginate.`)},
      {id: `${id}-unlisted-read`, when: on, conditions: argv(narrow(read)), requires_any: allowed,
        on_unmet: {decision: destructive, message: "Read one endpoint of a repository outside the project's GitHub repository setting. gh uses the signed-in account, so the response can include private content that account can open. Approval covers this request only."}});
  }
  pack.variables.unlisted_reads = {type: 'boolean', default: false,
    description: 'With the repository setting, ask instead of refusing when gh api reads one endpoint of an unlisted repository on github.com with a plain GET. Strict still refuses. gh uses the signed-in account and may return private content, and the agent host may answer an Ask without showing it to a person.',
    setup: {question: 'Ask before gh api reads a repository outside the list?', unset: 'Refuse those reads', ask_when: [{var: 'repository', set: true}]}};

  path.requires_any.push(branch({...path.requires_any[0].arguments, operands: endpoint({regex: labelPath})}));
  path.on_unmet.message = `${path.on_unmet.message} A label name may use %20 for a space in the last segment; gh label edit NAME -R OWNER/REPO takes the plain name.`;
  rule('repository-rest-read-0').conditions.arguments.values.push(...['-H', '--header'].map(name => ({name, match: acceptHeader})));

  const change = 'Change remote GitHub state; review the operation and any local input files.';
  for (const [id, reason] of [
    ['issue-pr-create', 'Create an issue or pull request. Loose and Recommended allow this; Strict asks, to review the text and any local body file.'],
    ['issue-pr-change', 'Comment on, edit, close or reopen an issue or pull request. Loose and Recommended allow this; Strict asks, to review the text and any local body file.'],
  ]) for (const entry of [rule(id), rule(`${id}-codex-prefix`)]) entry.reason = replace(entry.reason, change, reason);

  const quiet = structuredClone(rule('repository-rest-read-0').conditions.arguments.values.filter(({name}) => expressionOptions.includes(name)));
  const patch = rule('repository-branch-delete');
  pack.rules.push(
    {id: 'command-help', conditions: argv(help), decision: reads, reason: 'Print local GitHub CLI usage.'},
    {id: 'repository-scoped-search', when, conditions: argv(search(repoOptions, quiet)), decision: reads,
      reason: 'Search code, issues, pull requests or commits in listed repositories.'},
    {id: 'label-change', conditions: argv(open(labelChange)), decision: routine,
      reason: "Create a label or change a label's color or description; Strict asks."},
    {id: 'label-rename', conditions: argv({...open(labelRename), require_any: ['-n', '--name']}), decision: review,
      reason: 'Rename a label on every issue and pull request that has it; searches and automation using the old name stop matching.'},
    {id: 'label-delete', conditions: argv(open(labelDelete)), decision: destructive,
      reason: 'Delete a label, removing it from every issue and pull request.'},
    {id: 'issue-transfer', conditions: argv(open({kind: 'options', prefix: ['issue', 'transfer'], flags: [], values: [], operands: {match: text, min: 2, max: 2}})),
      decision: review, reason: "Move the numbered issue from the -R repository to the destination repository named after it. The issue takes the destination's visibility, so check who can read it there."},
    {...structuredClone(patch), id: 'repository-label-update',
      conditions: argv({...patch.conditions.arguments,
        values: [...['-X', '--method'].map(name => ({name, match: 'PATCH'})), '--input', '-f', '--raw-field', '-F', '--field',
          ...quiet, {name: '--hostname', match: 'github.com'}],
        operands: endpoint({regex: 'repos/[^/\\s]+/[^/\\s]+/labels/[^/\\s]+'}), require_any: ['-X', '--method']}),
      reason: 'Change a label in a listed repository; a new_name field renames it everywhere. gh label edit changes a color or description without this review.'},
  );
  for (const {id, on_unmet} of pack.preconditions)
    if (on_unmet.message?.length > 512) throw Error(`${id} guidance is ${on_unmet.message.length} characters`);
  return pack;
}

export async function githubRepositoryMaintenanceInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  const old = new Set(JSON.parse(await readFile(new URL('pack.yml', previous))).rules.map(rule => rule.id));
  inventory.commands.find(entry => entry.name === 'gh').rule_ids
    .push(...(await githubRepositoryMaintenancePack()).rules.map(rule => rule.id).filter(id => !old.has(id)));
  return inventory;
}

// Retained cases whose decision this version changes on purpose: an Accept media
// type on a scoped GET (#94) and label creation in a listed repository (#89).
export const changedExpectations = {
  'scoped-read-values-label-create-loose': 'allow', 'scoped-read-values-label-create-recommended': 'allow',
  'scoped-read-values-label-create-strict': 'ask',
  'scoped-rest-header-loose': 'allow', 'scoped-rest-header-recommended': 'allow', 'scoped-rest-header-strict': 'allow',
};
export async function retainedCases(name) {
  const source = await readFile(new URL(name, previous), 'utf8');
  const document = JSON.parse(source);
  const changed = document.cases.filter(row => Object.hasOwn(changedExpectations, row.name));
  for (const row of changed) row.expected = changedExpectations[row.name];
  return changed.length ? JSON.stringify(document, null, 2) + '\n' : source;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# GitHub permissions ${version}

With the repository setting, these commands work in listed repositories:

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`gh search code\`, \`issues\`, \`prs\` and \`commits\` with \`-R OWNER/REPO\` | Allow | Allow | Allow |
| \`gh api repos/OWNER/REPO/... -H 'Accept: application/vnd.github.raw'\` | Allow | Allow | Allow |
| \`gh label create\` and \`gh label edit\` with \`--color\` or \`--description\` | Allow | Allow | Ask |
| \`gh label edit NAME --name NEW\` | Ask | Ask | Ask |
| \`gh label delete NAME\` | Ask | Ask | Deny |
| \`gh issue transfer NUMBER DESTINATION -R SOURCE\`, both listed | Ask | Ask | Ask |
| \`gh api repos/OWNER/REPO/labels/NAME --method PATCH\` | Ask | Ask | Ask |

\`\`\`sh
gh search code "parse config" -R acme/web --extension rs --json path
gh label edit "product: tools" -R acme/web --color 1d76db
gh issue transfer 461 acme/web-internal -R acme/web
\`\`\`

Repeat \`-R\` to search several listed repositories. A search is refused without
\`-R\`, with \`--owner\`, with the qualifiers \`repo:\`, \`org:\`, \`user:\` or
\`owner:\`, and with \`OR\`, \`AND\`, \`NOT\`, quotes or parentheses, because those can
reach past the listed repositories.

Only an \`Accept\` header naming \`application/json\` or an
\`application/vnd.github\` media type reads without review. Other headers ask.
A label name in a REST path may write a space as \`%20\` in the last segment;
other escapes are refused.

\`gh COMMAND VERB --help\` prints local usage and needs no repository.

## Read a repository outside the list

A \`gh api\` request for an unlisted repository is refused, and the refusal names
the repository setting. To review single reads instead, for example of an
upstream project, set \`unlisted_reads\` to \`true\`. Loose and Recommended then
ask for a plain GET of one endpoint on github.com; Strict still refuses.

\`\`\`sh
gh api 'repos/example/upstream/contents/src?ref=main'
\`\`\`

Before turning it on, consider:

- gh uses the signed-in account, so a response can include private content that
  account can open.
- The agent host decides how an Ask is answered and may approve it without
  showing it to a person.
- An approval covers one request. It does not add the repository to the list.

Requests with a method, headers, fields, a body or pagination, other hosts and
GraphQL keep their refusal. Without the repository setting, \`unlisted_reads\` has
no effect.

Other decisions follow [0.11.25](../0.11.25/README.md).

Generate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-maintenance.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of await caseFileNames(previous)) await writeFile(new URL(name, candidate), await retainedCases(name));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await githubRepositoryMaintenancePack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await githubRepositoryMaintenanceInventory()) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(githubRepositoryMaintenanceCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
