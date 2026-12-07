// GitHub 0.11.23 exports Codex prefixes for the `gh` commands Shield allows in
// Recommended that need the network, so Codex stops asking for network access
// after Shield allowed the command.
//
// Codex matches a prefix against the command text, not the rule's grammar, and
// runs every command it covers outside its sandbox. Shield still decides each
// full command, and refuses an Ask under a published prefix instead of letting
// Codex prompt (the agent can still request a one-time approval). So a prefix
// belongs only where nearly every command under it is allowed or denied:
//
// - Reads, and `gh release download`, whose destination Shield checks against
//   the writable folders, export prefixes from their own rules.
// - Writes to GitHub (`issue`/`pr` create, comment, edit, close and reopen,
//   `pr ready`, `run rerun`) export from a copy of their rule that is active only
//   with the repository setting, where scope rules refuse unlisted or missing
//   repositories, like `issue-comment` in 0.11.17.
// - `excluded` lists the other rules that allow in Recommended, with the reason.
//
// Shield writes a rule's prefixes only in profiles where the rule allows. No
// Shield decision changes.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubCodexPrefixCases } from './github-codex-prefix-cases.mjs';

export const version = '0.11.23';
export const previous = packDirectory('github', '0.11.22');
export const destination = packDirectory('github', version);

// Prefixes each existing rule exports after this release (rules that already
// exported prefixes keep theirs first).
export const prefixes = {
  'issue-pr-list': [['gh', ['issue', 'pr'], 'list']],
  'issue-pr-view': [['gh', ['issue', 'pr'], 'view']],
  'issue-comment': [['gh', 'issue', 'comment']],
  'read-options': [['gh', 'label', 'list'], ['gh', ['release', 'workflow'], 'view'], ['gh', 'repo', 'list']],
  'release-list': [['gh', 'release', 'list']],
  'release-download': [['gh', 'release', 'download']],
  'run-workflow-list': [['gh', ['run', 'workflow'], 'list']],
  'run-view': [['gh', 'run', 'view']],
  'run-watch': [['gh', 'run', 'watch']],
  'repo-view': [['gh', 'repo', 'view']],
  'pr-diff-checks': [['gh', 'pr', ['diff', 'checks']]],
  'project-view': [['gh', 'project', 'view']],
  'project-list': [['gh', 'project', 'list']],
  'project-items-fields': [['gh', 'project', ['item-list', 'field-list']]],
  'auth-status': [['gh', 'auth', 'status']],
};

// Writes to GitHub: [source rule, copy id, prefixes]. Each copy keeps its source's
// grammar and decision and is active only with the repository setting.
export const scopedCopies = [
  ['issue-pr-create', 'issue-pr-create-codex-prefix', [['gh', ['issue', 'pr'], 'create']]],
  ['issue-pr-change', 'issue-pr-change-codex-prefix', [['gh', 'pr', 'comment'], ['gh', ['issue', 'pr'], ['edit', 'close', 'reopen']]]],
  ['pr-ready', 'pr-ready-codex-prefix', [['gh', 'pr', 'ready']]],
  ['run-rerun', 'run-rerun-codex-prefix', [['gh', 'run', 'rerun']]],
];
export const scopedWhen = [{var: 'repository', set: true}];

// Rules that allow in Recommended and export no prefix, with the reason.
export const excluded = {
  'local-0': 'local: gh --version needs no network',
  'local-1': 'local: gh --help needs no network',
  'local-2': 'local: gh help needs no network',
  'issue-edit-help': 'local help',
  'api-help': 'local help',
  'help-topic-issue-edit': 'local help',
  'help-topic-api': 'local help',
  'actionlint-info': 'actionlint runs locally',
  'actionlint-check': 'actionlint runs locally',
  'actionlint-stdin': 'actionlint runs locally',
  'graphql-read-0': 'gh api: the prefix would cover every API call, and Asks under it would become refusals',
  'graphql-mutation-routine': 'gh api: the prefix would cover every API call, and Asks under it would become refusals',
  'repository-rest-read-0': 'gh api: the prefix would cover every API call, and Asks under it would become refusals',
  'repository-job-log': 'gh api: the prefix would cover every API call, and Asks under it would become refusals',
  'repository-search-public': 'gh search repos also matches cli-public-repository-search, which asks; under a prefix those Asks would become refusals',
  'pr-view-branch': 'covered by the issue-pr-view prefix gh pr view',
  'release-download-stdout': 'covered by the release-download prefix gh release download',
  'issue-batch-label-edit': 'covered by the issue-pr-change-codex-prefix prefix gh issue edit',
  'issue-pr-create': 'exported by issue-pr-create-codex-prefix with the repository setting',
  'issue-pr-change': 'exported by issue-pr-change-codex-prefix with the repository setting',
  'pr-ready': 'exported by pr-ready-codex-prefix with the repository setting',
  'run-rerun': 'exported by run-rerun-codex-prefix with the repository setting',
};

export async function githubCodexPrefixesPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const find = id => {
    const rule = pack.rules.find(entry => entry.id === id);
    if (!rule) throw Error(`missing rule ${id}`);
    return rule;
  };
  for (const [id, list] of Object.entries(prefixes)) find(id).agents = {codex: {prefixes: structuredClone(list)}};
  for (const [source, id, list] of scopedCopies) {
    const copy = structuredClone(find(source));
    if (copy.when || copy.agents) throw Error(`${source} changed`);
    pack.rules.push({...copy, id, when: structuredClone(scopedWhen), agents: {codex: {prefixes: structuredClone(list)}}});
  }
  return pack;
}

export async function githubCodexPrefixesInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'gh').rule_ids.push(...scopedCopies.map(([, id]) => id));
  return inventory;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

export const guide = `# canonic/github ${version}

Codex runs a command outside its sandbox without asking when it starts with a
prefix that an allowing Shield rule exports. This release exports prefixes for
the \`gh\` commands Shield allows in Recommended that need the network, so Codex
no longer asks for network access after Shield allowed one:

- Reads: \`gh issue\`/\`pr\`/\`run\`/\`workflow\`/\`release\`/\`repo\` list and view,
  \`gh pr diff\`/\`checks\`, \`gh run watch\`, \`gh project\` view, list,
  item-list and field-list, and \`gh auth status\`.
- \`gh release download\`, whose destination Shield checks against the
  writable folders.
- With the repository setting only: \`gh issue\`/\`pr\` create, comment, edit,
  close and reopen, \`gh pr ready\` and \`gh run rerun\`.

Shield writes a prefix only in profiles where its rule allows; Strict exports
only the reads Strict allows. Shield still decides each full command, and no
decision changes. In Codex, a command a prefix covers can't be asked about:
Shield refuses it instead, and the agent can request a one-time approval. For
example, \`gh run list --commit SHA\` asks in Strict and is refused in Codex
there.

\`gh api\` exports no prefix, because one would cover every API call, including
those Shield asks about. Help, version and \`actionlint\` run locally and need
none.

See [0.11.22](../0.11.22/README.md) for other decisions.

Generate with \`node scripts/build-github-codex-prefixes.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-codex-prefixes.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubCodexPrefixesPack()) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await githubCodexPrefixesInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubCodexPrefixCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
