// GitHub 0.11.30: `pull_request_merges`, `pull_request_reviews` and `releases`
// decide whether merging, reviewing and publishing ask, Allow by default. `ask`
// restores the 0.11.29 reviews.
//
// Some forms ask with either value: bypassing branch protection (`--admin`),
// replacing release assets (`--clobber`), and sending a local file from outside
// the approved read folders. Deleting releases and assets keeps its own review.
export const settingDeclarations = {
  pull_request_merges: {
    type: 'choice', values: ['allow', 'ask'], default: 'allow',
    description: 'Whether merging a pull request asks first, through gh pr merge or the MCP merge tool. This includes auto-merge and deleting the merged branch. Bypassing branch protection with --admin, and merging through gh api, ask with either value.',
    setup: {question: 'Let the agent merge pull requests without asking?'},
  },
  pull_request_reviews: {
    type: 'choice', values: ['allow', 'ask'], default: 'allow',
    description: 'Whether submitting a pull request review asks first, through gh pr review or a plain gh api request. This includes approvals, which can count towards required reviews, and requests for changes.',
    setup: {question: 'Let the agent submit pull request reviews, including approvals, without asking?'},
  },
  releases: {
    type: 'choice', values: ['allow', 'ask'], default: 'allow',
    description: 'Whether gh release create, edit and upload ask first. Deleting a release or an asset, replacing assets with --clobber, and uploading files from outside the approved folders ask with either value.',
    setup: {question: 'Let the agent publish and edit GitHub releases without asking?'},
  },
};

/** Rules added to the pack, in command index order. */
export const addedRules = ['api-pull-review'];
/** Gates that ask with either value of the settings. */
export const addedGates = ['cli-pr-merge-admin', 'cli-release-clobber', 'cli-pull-request-file', 'cli-release-files', 'cli-release-label'];

/** Text that still named the Loose, Recommended and Strict profiles, which pack format 2 removed. */
export const profileText = [
  [' in Recommended or Strict.', '.'],
  [' Loose and Recommended allow this; Strict asks, to review the text and any local body file.', ''],
  ['; Strict asks.', '.'],
  [' Strict still refuses.', ''],
  ['ask (default) asks in every profile; profile uses their profile decision and does not confine writes to the repository.',
    "ask (default) always asks; profile uses each mutation's own decision and does not confine writes to the repository."],
];
export function withoutProfileText(value) {
  if (typeof value === 'string') return profileText.reduce((text, [from, to]) => text.replace(from, to), value);
  if (Array.isArray(value)) return value.map(withoutProfileText);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutProfileText(item)]));
}

/** The pack description, which said that publishing always asks. */
export function describeActions(description) {
  const from = 'Asks before API writes, publishing, credential changes,';
  if (!description.includes(from)) throw Error('GitHub pack description changed');
  return description.replace(from, 'Settings decide whether merges, reviews, releases and workflow runs ask. Asks before API writes, credential changes,');
}

const asks = setting => ({setting, equals: 'ask'});
const leading = {flags: [], values: ['-R', '--repo'], interleaved: true};
// A file that may be sent to GitHub: in an approved read folder, outside
// repository internals, agent settings and the usual credential files.
const sendable = {path: {within: {root: 'read'},
  exclude: ['.git', '.shield', '.claude', '.codex', '.ssh', '.aws', '.env', '.mcp.json'].map(path => ({root: 'read', path}))}};
const paths = names => Object.fromEntries(names.map(name => [name, sendable]));

/** Each argument is anything but `flag`, with or without a value. */
const without = flag => ({arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: {regex: `${flag}(?s:=.*)?`}}}}});

export function addActionSettings(pack) {
  const rule = id => {
    const found = pack.rules.find(entry => entry.id === id);
    if (!found) throw Error(`GitHub pack has no ${id}`);
    return found;
  };
  const insertAfter = (id, ...rules) => pack.rules.splice(pack.rules.indexOf(rule(id)) + 1, 0, ...rules);
  const gate = (id, executable, prefix, requires, message) => pack.preconditions.push({id,
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'prefix', leading, values: prefix}},
    requires_any: [requires], on_unmet: {decision: 'ask', message}});
  const {executable} = rule('review-pr-merge').conditions;

  // Merges.
  for (const id of ['pr-merge', 'review-pr-merge']) {
    rule(id).when = [asks('pull_request_merges')];
    rule(id).reason = 'Review merging a pull request.';
  }
  gate('cli-pr-merge-admin', executable, ['pr', 'merge'], without('--admin'),
    '--admin merges a pull request that does not meet the branch protection requirements. Leave it out to merge without this review, or use --auto to merge once they are met.');
  // An MCP tool with no matching rule asks, so the default needs its own Allow.
  const privileged = rule('mcp-create_or_update_file');
  const {tool} = privileged.conditions;
  tool.one_of = tool.one_of.filter(name => name !== 'merge_pull_request');
  const merge = {id: 'mcp-merge_pull_request', conditions: {...structuredClone(privileged.conditions), tool: 'merge_pull_request'},
    decision: 'allow', reason: 'Merge a pull request.'};
  insertAfter(privileged.id, {...structuredClone(merge), when: [{setting: 'pull_request_merges', equals: 'allow'}]},
    {...structuredClone(merge), id: 'mcp-merge_pull_request-review', when: [asks('pull_request_merges')], decision: 'ask',
      reason: 'Review merging a pull request.'});

  // Reviews. Every other API write asks through review-api, so the API form
  // needs its own Allow too. It sends no `-F name=@path` file.
  rule('review-pull-reviews').when = [asks('pull_request_reviews')];
  const submit = rule('repository-pull-review-submit');
  submit.when.push(asks('pull_request_reviews'));
  const conditions = structuredClone(submit.conditions);
  conditions.arguments.values = conditions.arguments.values.map(value =>
    value === '-F' || value === '--field' ? {name: value, match: {not: {regex: '(?s:[^=]*=@.*)'}}} : value);
  conditions.arguments.operands.match = {regex: 'repos/[A-Za-z0-9][A-Za-z0-9-]*/\\.*[A-Za-z0-9_-][A-Za-z0-9_.-]*/pulls/[1-9][0-9]*/reviews'};
  insertAfter(submit.id, {id: 'api-pull-review', when: [{setting: 'pull_request_reviews', equals: 'allow'}], conditions,
    decision: 'allow', reason: 'Submit a review on a pull request.',
    requirements: {argument_paths: {grammar: structuredClone(conditions.arguments), options: paths(['--input'])}},
    on_unmet: {decision: 'ask', message: '--input sends a local file to GitHub. Use a file in an approved folder, outside agent settings and credential files.'}});
  gate('cli-pull-request-file', executable, ['pr', {one_of: ['merge', 'review']}],
    {argument_paths: {grammar: {kind: 'options', prefix: ['pr', {one_of: ['merge', 'review']}], leading,
      flags: ['--admin', '--auto', '--delete-branch', '-d', '--disable-auto', '--merge', '-m', '--rebase', '--squash', '-s',
        '--approve', '-a', '--comment', '-c', '--request-changes', '-r'],
      values: ['--author-email', '-A', '--body', '-b', '--body-file', '-F', '--match-head-commit', '--subject', '-t', '-R', '--repo'],
      operands: true, unknown_options: 'skip'}, options: paths(['--body-file', '-F'])}},
    '--body-file sends a local file to GitHub. Use a file in an approved folder, outside agent settings and credential files, or pass the text with --body.');

  // Releases. `new` is gh's alias of `create`.
  const verbs = {one_of: ['create', 'new', 'edit', 'upload']};
  const releases = rule('review-releases');
  releases.when = [asks('releases')];
  releases.conditions.arguments.values = ['release', structuredClone(verbs)];
  gate('cli-release-clobber', executable, ['release', 'upload'], without('--clobber'),
    '--clobber deletes the existing assets of the same name before it uploads the new ones, and a failed upload loses them. Upload under a new name to avoid this review.');
  // The tag is an operand too: as a relative name it stays in the working
  // folder. gh expands globs itself, so a quoted one names unchecked files.
  gate('cli-release-files', executable, ['release', verbs],
    {argument_paths: {grammar: {kind: 'options', prefix: ['release', verbs], leading,
      flags: ['-d', '-p', '--help'],
      optional_values: ['--draft', '--fail-on-no-commits', '--generate-notes', '--latest', '--notes-from-tag', '--prerelease',
        '--verify-tag', '--clobber'],
      values: ['--discussion-category', '--notes', '-n', '--notes-file', '-F', '--notes-start-tag', '--tag', '--target', '--title', '-t',
        '-R', '--repo'],
      operands: true, unknown_options: 'skip'},
    options: paths(['--notes-file', '-F']), operands: {path: {...sendable.path, match: {regex: '[^*?\\[\\]{}\\\\]*'}}}}},
    'This release command sends local files to GitHub. Name each file, without wildcards, in an approved folder outside agent settings and credential files.');
  // gh reads `FILE#LABEL` as a file and its label, while the check above reads
  // one path. A label with `..` could hide where the file is, and a label after
  // `.env` hides the name of the file.
  gate('cli-release-label', executable, ['release', verbs],
    {arguments: {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: {
      regex: '(?s:.*#.*/\\.\\.(?:/.*)?)|(?s:(?:.*/)?\\.(?:env|mcp\\.json)#.*)'}}}}},
    'The label after # hides which file this command sends to GitHub. Leave the label out, or use one without a path.');

  // The destination folder is already checked, as for gh release download.
  const download = rule('run-download');
  download.decision = 'allow';
  download.reason = 'Download workflow artifacts from a listed repository into an approved writable folder.';

  for (const [name, declaration] of Object.entries(settingDeclarations)) pack.settings[name] = structuredClone(declaration);
  pack.description = describeActions(pack.description);
  Object.assign(pack, withoutProfileText(pack));
}

/** The command index with the added rule listed under gh. */
export function actionSettingsInventory(inventory) {
  const gh = inventory.commands.find(({name}) => name === 'gh');
  if (!gh) throw Error('GitHub command index has no gh');
  gh.rule_ids.push(...addedRules);
  return inventory;
}
