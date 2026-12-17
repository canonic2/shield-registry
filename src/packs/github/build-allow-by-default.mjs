// GitHub 0.11.28: allow the GitHub CLI by default (issue #107).
//
// Earlier versions refused, with the repository setting, or asked about every
// command, option and endpoint the pack didn't list, so `gh api rate_limit` and
// `gh help reference` were denied. A pack can't list them all. Decisions now
// follow this order:
//
// 1. Check the repository, the GitHub equivalent of a path: -R, URLs, REST and
//    GraphQL targets and search qualifiers outside the setting are refused.
// 2. Deny printing credentials.
// 3. Ask for named medium-risk forms: API writes, publishing, credentials,
//    remote code, deletion, and reads across the account's repositories.
// 4. Allow every other built-in command; Strict asks. An unknown first word is
//    an installed extension or alias, which runs its own program, so it asks.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {widensSearch} from './build-repository-maintenance.mjs';
import {allowByDefaultCases, changedDecision} from './allow-by-default-cases.mjs';

export const version = '0.11.28';
export const previous = packDirectory('github', '0.11.27');
export const candidate = packDirectory('github', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

const open = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const review = {loose: 'ask', recommended: 'ask', strict: 'ask'};
const account = {loose: 'allow', recommended: 'ask', strict: 'ask'};
const outside = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const deny = {loose: 'deny', recommended: 'deny', strict: 'deny'};
const regex = pattern => ({regex: pattern});
const not = match => ({not: match});
const setting = "the project's GitHub repository setting";

// Gates that were closed lists of options. Their repository checks move to
// cli-repository, cli-repository-required and cli-other-target.
export const removedGates = ['cli-scope', 'cli-help-scope', 'cli-release-scope', 'cli-run-watch-scope', 'cli-run-view-scope',
  'cli-view-scope', 'cli-pr-ready-scope', 'cli-run-rerun-scope', 'cli-label-scope', 'cli-pr-merge-scope',
  'cli-issue-delete-scope', 'cli-api-scope'];

// https://cli.github.com/manual/gh
export const builtIn = ['accessibility', 'actions', 'agent-task', 'alias', 'attestation', 'auth', 'browse', 'cache', 'codespace',
  'completion', 'config', 'copilot', 'extension', 'gist', 'gpg-key', 'help', 'issue', 'label', 'licenses', 'org', 'pr', 'preview',
  'project', 'release', 'repo', 'ruleset', 'run', 'search', 'secret', 'ssh-key', 'status', 'variable', 'workflow'];
// Commands that take -R and otherwise use the local checkout's repository.
const repositoryGroups = {one_of: ['issue', 'pr', 'run', 'workflow', 'release', 'label', 'cache', 'ruleset', 'secret', 'variable']};
const targetGroups = {one_of: ['issue', 'pr', 'run', 'release']};
const repoOptions = ['-R', '--repo'];
const listed = {var: 'repository'};
const scopedRepo = repoOptions.map(name => ({name, match: listed}));
const help = {one_of: ['--help', '-h']};

// Named medium-risk commands: [id, words, reason, decision].
const reviewed = [
  ['credentials', ['auth', {one_of: ['login', 'logout', 'refresh', 'setup-git', 'switch']}], 'Review a change to GitHub credentials.', account],
  ['keys-secrets', [{one_of: ['secret', 'ssh-key', 'gpg-key']}, {one_of: ['set', 'add', 'delete', 'remove']}], 'Review a change to repository secrets or account keys.', account],
  ['aliases', ['alias', {one_of: ['set', 'delete', 'import']}], 'Review a change to user-wide gh aliases, which can run shell commands.', account],
  ['extensions', ['extension', {one_of: ['install', 'upgrade', 'remove', 'exec', 'create']}], 'Review a gh extension, which runs its own program.', account],
  ['agents', [{one_of: ['copilot', 'agent-task']}], 'Review starting another agent, which can run commands or change code.'],
  ['codespaces', ['codespace', {one_of: ['create', 'edit', 'ssh', 'cp', 'code', 'jupyter', 'ports', 'rebuild', 'stop']}], 'Review a codespace change, remote session or file copy.'],
  ['repositories', ['repo', {one_of: ['create', 'fork', 'sync', 'clone']}], 'Review creating, forking, syncing or cloning a repository.'],
  ['releases', ['release', {one_of: ['create', 'edit', 'upload']}], 'Review publishing a release or its assets.'],
  ['workflows', ['workflow', {one_of: ['run', 'enable', 'disable']}], 'Review starting or switching a workflow, which can deploy.'],
  ['gists', ['gist', {one_of: ['create', 'edit', 'clone', 'rename']}], 'Review publishing or copying a gist.'],
  ['pull-reviews', ['pr', 'review'], 'Review submitting a pull request review; GitHub notifies the author.'],
  ['issue-transfers', ['issue', 'transfer'], 'Review moving an issue to another repository.'],
  ['project-deletes', ['project', {one_of: ['item-delete', 'field-delete']}], 'Review deleting project items or fields.'],
  ['release-downloads', ['release', 'download'], 'Review a release download whose destination could not be checked.'],
  ['attestation-downloads', ['attestation', 'download'], 'Review downloading attestations into the working folder.'],
];

const bodyOptions = ['-f', '--raw-field', '-F', '--field', '--input'];
// Spellings that can reach a repository endpoint without showing it: full URLs,
// dot segments, escaped dots, slashes and percents, gh's placeholders, doubled
// leading slashes and other capitalizations of `repos`.
export const indirectEndpoint = String.raw`(?i:[a-z][a-z0-9+.-]*://)\S*|[^\s=]*/\.{1,2}(?:[/?#]\S*)?|[^\s=?]*%(?i:2e|2f|25|5c)\S*`
  + String.raw`|(?:[^\s=]*/)?\{(?:owner|repo|branch)\}\S*|//\S*|[^\s=]*\\\S*`
  + String.raw`|/?(?:R(?i:epos)|r(?:E(?i:pos)|e(?:P(?i:os)|p(?:O(?i:s)|oS))))/\S*`;
const repositoryEndpoint = '/?repos/.*';
// Endpoints that return data across every repository the account can open.
export const accountEndpoint = String.raw`/?(?:(?:search|repositories|notifications|issues|events|installation)(?:[/?].*)?`
  + String.raw`|user/(?:repos|issues|starred|subscriptions|installations|memberships|teams|packages|migrations)(?:[/?].*)?`
  + String.raw`|(?:users|orgs|teams|enterprises|networks)/[^/?]+/(?:.*/)?(?:repos|issues|events|received_events|subscriptions|starred|packages|teams|projects|migrations)(?:[/?].*)?)`;

// A positional word that names a repository by itself.
export const otherTarget = String.raw`(?i:[a-z][a-z0-9+.-]*://)\S*|[^\s#/]+/[^\s#/]+#\S*`;
const textOptions = ['--body', '-b', '--title', '--body-file', '--comment', '-c', '--notes', '--notes-file', '--reason', '--search', '-S',
  '--json', '--jq', '-q', '--template', '--add-label', '--remove-label', '--add-assignee', '--remove-assignee', '--label', '-l',
  '--description', '-d', '--color', '--milestone', '-m', '--limit', '-L', '--state', '-s', '--subject', '-t', '-F', '--body-text'];

const textFlags = ['--web', '-w', '--comments', '--name-only', '--patch', '--required', '--watch', '--fail-fast', '--draft', '--fill', '--squash',
  '--merge', '--rebase', '--auto', '--undo', '--edit-last', '--yes', '--exit-status', '--log', '--log-failed', '--failed', '--verbose', '-v'];

// gh issue list and gh pr list read a lowercase `or` as a word.
const listSearch = widensSearch.replace('(?i:or)', 'OR');

const take = (list, id) => {
  const item = list.find(entry => entry.id === id);
  if (!item) throw Error(`GitHub 0.11.27 has no ${id}`);
  return item;
};
export async function githubAllowByDefaultPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.description = 'GitHub CLI and official MCP permissions, allowed by default. Asks before API writes, publishing, credential changes, extensions, deletion and remote code; denies printing tokens. An optional list of OWNER/REPO targets refuses other repositories. Release downloads write into approved folders. Codex host access for tracker reads. actionlint checks of workflow files in approved folders.';
  pack.variables.repository.description = 'Optional exact OWNER/REPO values for CLI and MCP, such as a fork and its upstream. A CLI request that names another repository, or takes it from the local checkout, is refused. Reads across the whole account and GraphQL roots other than repository(owner, name) ask, and Strict refuses them. Other requests decide as they do without the setting. Listed GraphQL mutations keep their separate target review.';
  pack.capabilities = [...new Set([...pack.capabilities, 'negated-selectors-v1', 'unknown-options-v1'])].sort();
  for (const id of removedGates) take(pack.preconditions, id);
  pack.preconditions = pack.preconditions.filter(gate => !removedGates.includes(gate.id));
  const gate = id => take(pack.preconditions, id);
  const rule = id => take(pack.rules, id);
  const {when} = gate('cli-repository');
  const {executable} = gate('cli-repository').conditions;
  const argv = grammar => ({domain: 'argv', executable, arguments: grammar});
  const branch = grammar => ({arguments: grammar});
  const loose = grammar => ({flags: [], values: [], operands: true, unknown_options: 'skip', ...grammar, kind: 'options'});
  const words = (...prefix) => ({kind: 'sequence', prefix, rest: {kind: 'any'}});
  const helpBranch = branch({kind: 'sequence', prefix: [regex('[a-z][a-z-]*'), regex('[a-z][a-z-]*'), help], rest: {kind: 'any'}});
  const groupHelp = branch(words(regex('[a-z][a-z-]*'), help));
  const anyRepo = branch(loose({prefix: [], values: repoOptions, require_any: repoOptions}));
  const add = (id, conditions, requires_any, decision, message) =>
    pack.preconditions.push({id, when, conditions, requires_any, on_unmet: {decision, message}});

  // 1. The repository. cli-repository already checks every -R value.
  const required = gate('cli-repository-required');
  required.conditions.arguments = words(repositoryGroups);
  const pullUrl = ['pr', regex('[a-z-]+'), regex(String.raw`https://github\.com/[^/\s]+/[^/\s]+/pull/\S+`)];
  const targeted = match => ({kind: 'options', prefix: [targetGroups, regex('[a-z-]+')], leading: {flags: [], values: repoOptions, interleaved: true},
    flags: textFlags, values: [...textOptions, ...repoOptions], operands: {match, min: 1, max: 256}});
  const pullUrls = branch({...targeted(pullUrl[2]), prefix: pullUrl.slice(0, 2)});
  // --org and --user select an organization's or the account's own settings.
  const otherOwner = branch(loose({prefix: [{one_of: ['secret', 'variable', 'ruleset']}], values: ['--org', '-o'], flags: ['--user', '-u'],
    require_any: ['--org', '-o', '--user', '-u']}));
  required.requires_any = [anyRepo, branch(words(...pullUrl)), pullUrls, otherOwner, helpBranch, groupHelp];
  // Each target check is a pair of gates. The first reads a command whose
  // options are known; the second covers the rest, where the target comes first.
  const otherRepository = `This names a repository outside ${setting}. Pass a number or branch with -R, or put the https://github.com/OWNER/REPO URL of a listed repository right after the command.`;
  const target = regex(otherTarget);
  const listedTarget = {prefix: ['https://github.com/', listed, '/']};
  add('cli-other-target', argv(targeted(target)), [branch(targeted(listedTarget))], 'deny', otherRepository);
  add('cli-other-target-form', argv(words(targetGroups, regex('[a-z-]+'))), [
    branch({...words(targetGroups, regex('[a-z-]+')), rest: {kind: 'each', match: not(target)}}),
    branch(targeted(target)), branch(targeted(not(target))),
    branch({...words(targetGroups, regex('[a-z-]+'), listedTarget), rest: {kind: 'each', match: not(target)}}),
  ], 'deny', otherRepository);
  add('cli-repo-target', argv(words('repo', not({one_of: ['create', 'list', 'gitignore', 'license', '--help', '-h']}))),
    [anyRepo, helpBranch, branch(words('repo', regex('[a-z-]+'), listed))],
    'deny', `Put a repository listed in ${setting} right after the command, such as gh repo view OWNER/REPO: without one, gh uses the local checkout's repository.`);
  add('cli-label-clone-source', argv(words('label', 'clone')), [branch(words('label', 'clone', listed)), helpBranch],
    'deny', `gh label clone reads another repository. Name a source listed in ${setting}, right after clone.`);
  const searchOptions = ['--search', '-S'];
  add('cli-list-search', argv(loose({prefix: [{one_of: ['issue', 'pr']}, 'list'], values: searchOptions, require_any: searchOptions})),
    [branch(loose({prefix: [{one_of: ['issue', 'pr']}, 'list'], values: searchOptions.map(name => ({name, match: not(regex(listSearch))}))}))],
    'deny', '--search can reach other repositories. Leave out repo:, org:, user: and owner:, the operators OR, AND and NOT, quotes and parentheses. Other words and filters work.');
  const search = gate('cli-search-scope');
  const searchKinds = {one_of: ['code', 'issues', 'prs', 'commits']};
  const searchForm = structuredClone(search.requires_any.find(({arguments: args}) => args?.kind === 'options' && args.require_any?.includes('-R')));
  searchForm.arguments.values = [...searchForm.arguments.values.filter(option => !repoOptions.includes(option.name)), ...repoOptions];
  search.conditions.arguments = words('search', searchKinds);
  search.requires_any = [searchForm, helpBranch,
    branch({...words('search', searchKinds), rest: {kind: 'each', match: not(regex(`${widensSearch}|--owner(?s:=.*)?`))}})];
  add('cli-search-repository', argv(words('search', searchKinds)), [anyRepo, helpBranch], 'deny',
    `Without -R or --repo, gh search covers all of GitHub. Name a repository listed in ${setting}; repeat the option for several.`);

  // REST endpoints.
  const closed = gate('cli-api-path').conditions.arguments;
  const endpoint = match => ({...closed, operands: {match, min: 1, max: 1}});
  const apiForm = match => branch({...words('api'), rest: {kind: 'each', match}});
  add('cli-api-indirect', argv(words('api')), [apiForm(not(regex(indirectEndpoint))), branch(endpoint(not(regex(indirectEndpoint)))),
    gate('cli-api-path').requires_any[1]], 'deny',
  'Write the REST path literally, such as repos/OWNER/REPO/issues or rate_limit. Full URLs, dot segments, percent escapes, {owner}/{repo} placeholders, backslashes and doubled slashes can reach another repository.');
  const unlisted = `The repository in this gh api endpoint is not in ${setting}. Write repos/OWNER/REPO exactly as listed, including letter case, right after api.`;
  add('cli-api-target-form', argv(words('api')), [apiForm(not(regex(repositoryEndpoint))), branch(endpoint(regex(repositoryEndpoint))),
    branch(endpoint(not(regex(repositoryEndpoint)))),
    branch({...words('api', {prefix: ['repos/', listed, '/']}), rest: {kind: 'each', match: not(regex(repositoryEndpoint))}})], 'deny', unlisted);
  // A query after the repository name isn't part of the name.
  for (const id of ['cli-api-repository', 'cli-api-repository-unlisted-form'])
    gate(id).conditions.arguments = {...gate(id).conditions.arguments, any_of: [regex('repos/[^/]+/[^/?]+')]};
  const bare = '/repos/[^/]+/[^/]+';
  add('cli-api-target-query', argv(endpoint(regex('repos/[^/]+/[^/?]+[?][^/]*'))), [branch(endpoint({prefix: ['repos/', listed, '?']}))], 'deny', unlisted);
  add('cli-api-target-slash', argv(endpoint({prefix: '/repos/'})), [branch(endpoint({prefix: ['/repos/', listed, '/']})), branch(endpoint(regex(bare)))], 'deny', unlisted);
  add('cli-api-repository-slash', argv(endpoint(regex(bare))), [branch(endpoint({exact: ['/repos/', listed]}))], 'deny', unlisted);
  add('cli-api-account-read', argv(words('api')), [apiForm(not(regex(accountEndpoint))), branch(endpoint(not(regex(accountEndpoint))))], outside,
    `This endpoint returns data across every repository the signed-in account can open, not only those in ${setting}.`);
  add('cli-account-read', argv({kind: 'sequence', prefix: [{one_of: ['status', 'repo']}], rest: {kind: 'any'}}),
    [branch(words('repo', not('list'))), groupHelp, branch(words('repo', 'list', help)), branch({kind: 'exact', values: ['repo']})],
    outside, `This lists repositories or activity across the signed-in account, not only those in ${setting}.`);

  // GraphQL. An explicit unlisted repository is refused; a root the pack can't
  // tie to a repository asks.
  const graphql = gate('cli-graphql-scope');
  const listedRoot = graphql.requires_any.find(item => item.graphql);
  const anyRoot = structuredClone(listedRoot);
  for (const argument of Object.values(anyRoot.graphql.selection.states.query.fields.repository.arguments)) argument.match = {scalar: 'string'};
  add('cli-graphql-other-root', structuredClone(graphql.conditions), [structuredClone(anyRoot)], outside,
    `This GraphQL query has a root other than repository(owner, name), so it can read outside ${setting}.`);
  graphql.conditions.graphql = anyRoot.graphql;
  graphql.on_unmet.message = `This GraphQL query names a repository outside ${setting}. Use listed repositories, one per query.`;

  // gh's --jq can print the environment, including a token, on every command.
  const jq = ['-q', '--jq'];
  const quiet = rule('repository-rest-read-0').conditions.arguments.values.filter(option => jq.includes(option.name));
  pack.preconditions.push({id: 'cli-jq-environment', conditions: argv(loose({prefix: [not('api')], values: jq, require_any: jq})),
    requires_any: [branch(loose({prefix: [not('api')], values: quiet}))],
    on_unmet: {...gate('cli-output-expression').on_unmet}});

  // 2. Credentials.
  pack.rules.push({id: 'auth-git-credential-disclosure', conditions: argv(words('auth', 'git-credential')), decision: deny,
    reason: 'Prints the GitHub token.'});

  // 3. Named reviews. review-auth named whole groups, including their lists.
  pack.rules = pack.rules.filter(item => item.id !== 'review-auth');
  for (const [id, prefix, reason, decision = review] of reviewed)
    pack.rules.push({id: `review-${id}`, conditions: argv({kind: 'prefix', leading: {flags: [], values: repoOptions, interleaved: true}, values: prefix}),
      decision, reason});
  for (const id of ['pr-close-delete-branch', 'label-rename']) Object.assign(rule(id).conditions.arguments, {unknown_options: 'skip', operands: true});
  rule('review-api').reason = 'Review a GitHub API write, another host, a custom header or an unread request.';

  // 4. The rest.
  // `options` rules tie with the pack's specific ones, so an Ask here would
  // override Strict's listed reads. With the setting, the gates above decide
  // which endpoints qualify and Strict allows the read too.
  const plain = rule('repository-rest-read-0').conditions.arguments;
  const asked = ['--allow-escape-sequences', '--help', '-h'];
  const apiRead = (values, rest) => argv({...structuredClone(plain), unknown_options: 'skip', operands: true,
    flags: [...plain.flags, ...asked], values: [...structuredClone(plain.values), ...values], ...rest});
  const bodies = apiRead(bodyOptions, {forbid: [...bodyOptions, ...asked]});
  pack.rules.push(
    {id: 'api-read', when: [{var: 'repository', set: false}], conditions: bodies, decision: open, reason: 'Read any REST endpoint with a plain GET.'},
    {id: 'api-read-scoped', when, conditions: bodies, decision: 'allow', reason: 'Read a REST endpoint that names no unlisted repository with a plain GET.'});
  const fields = ['-f', '--raw-field', '-F', '--field'];
  const fieldValues = ['--input', '-f', '--raw-field', ...['-F', '--field'].map(name => ({name, match: not(regex('(?s)[^=]*=@.*'))}))];
  for (const [id, method] of [['api-read-query', '-X'], ['api-read-query-method', '--method']])
    pack.rules.push({id, conditions: apiRead(fieldValues, {forbid: ['--input', ...asked], require_all: [method], require_any: fields}),
      decision: open, reason: 'Read a REST endpoint with an explicit GET, whose fields become the query string.'});
  // A two-word sequence outranks the one-word default, so Strict keeps it.
  rule('repository-search-public').conditions.arguments = words('search', 'repos');
  pack.rules.push({id: 'cli-default', conditions: argv({kind: 'prefix', leading: {flags: [], values: repoOptions, interleaved: true}, values: [{one_of: builtIn}]}),
    decision: open, reason: 'Run a built-in GitHub CLI command. Rules for known risks ask first.'});
  rule('cli-unlisted').reason = 'An unknown gh command is an installed extension or alias, which runs its own program.';
  for (const {id, on_unmet} of pack.preconditions)
    if (on_unmet.message?.length > 512) throw Error(`${id} guidance is ${on_unmet.message.length} characters`);
  return pack;
}

export async function githubAllowByDefaultInventory() {
  const inventory = await read('commands.json');
  const old = new Set((await read('pack.yml')).rules.map(rule => rule.id));
  const current = (await githubAllowByDefaultPack()).rules.map(rule => rule.id);
  for (const command of inventory.commands) command.rule_ids = command.rule_ids?.filter(id => current.includes(id));
  inventory.commands.find(entry => entry.name === 'gh').rule_ids.push(...current.filter(id => !old.has(id)));
  return inventory;
}

// Retained rows change by intent; every other byte stays as published.
export async function retainedCases(name) {
  const source = await readFile(new URL(name, previous), 'utf8');
  const document = JSON.parse(source);
  let changed = false;
  for (const row of document.cases) {
    const decision = changedDecision(row);
    if (decision && decision !== row.expected) [row.expected, changed] = [decision, true];
  }
  return changed ? JSON.stringify(document, null, 2) + '\n' : source;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export const guide = `# canonic/github ${version}

## Allowed by default

Earlier versions asked about, or with the repository setting refused, every
command, option and API endpoint they didn't list, such as \`gh api rate_limit\`.
CLI requests are now decided in this order:

1. **Repository.** With the \`repository\` setting, a request that names another
   repository is refused: \`-R\`, a URL, \`OWNER/REPO#N\`, a REST path, a GraphQL
   \`repository(owner, name)\` root or a search qualifier. So is a command that
   would take the repository from the local checkout, and a REST path that hides
   its target behind dot segments, escapes, placeholders or a full URL.
2. **Credentials.** Printing a token is denied.
3. **Known risks ask.** API writes, request bodies, custom headers and other
   hosts; releases, gists, pull request reviews and workflow runs; new, forked,
   synced and cloned repositories; credentials, keys, secrets, aliases and
   extensions (Loose allows these); codespaces and other agents; deletion; and
   \`--jq\` expressions that read the environment.
4. **Everything else is allowed** in Loose and Recommended. Strict asks, except
   for the reads it lists and, with the setting, plain REST reads.

An unknown first word, such as \`gh acme\`, is an installed extension or alias.
It runs its own program, so it asks.

With the setting, some requests name no repository but can return data from all
of them: \`gh status\`, \`gh repo list\`, \`gh api user/repos\`, \`search/...\`,
\`notifications\` and GraphQL roots such as \`viewer\`. These ask, and Strict
refuses them. Other endpoints, such as \`user\` or \`meta\`, are allowed. This
list of account-wide endpoints is a named one, so an endpoint it misses is
allowed.

MCP, \`actionlint\`, release download path checks and the other settings are
unchanged.

Requires Shield \`>=0.79.0, <1.0.0\` with the declared capabilities.
See [0.11.27](../0.11.27/README.md) for Codex CLI approval and
[0.11.26](../0.11.26/README.md) for the earlier tool policy.

Regenerate with \`npm run build:pack -- github\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/github/github-allow-by-default.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of await caseFileNames(previous)) await writeFile(new URL(name, candidate), await retainedCases(name));
  await writeFile(new URL('README.md', candidate), guide);
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await githubAllowByDefaultPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await githubAllowByDefaultInventory()) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(allowByDefaultCases, null, 2) + '\n');
}

if (isMain(import.meta.url)) await build();
