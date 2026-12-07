// Git 0.11.0 allows everyday use by default and reviews known-harmful forms.
// 0.10.0 asked for every local command or option its grammars did not list, and
// for every network command, so routine work such as `git ls-remote --heads
// origin <branch>` or a new display option needed approval. This revision:
//
// - allows unlisted local commands and options in Loose and Recommended;
// - allows network reads (fetch, pull, ls-remote, clone, remote show/update,
//   submodule update/add/sync) and rebase in Recommended; push keeps asking;
// - adds explicit reviews for what the catch-all used to catch by accident:
//   programs run through options or configuration, reads and writes outside the
//   repository, interactive or executing rebases and forced fetch refspecs;
// - makes the existing destructive-option checks match short-option clusters
//   (`rm -rf`) and `--option=value` spellings (`--force-with-lease=main`).
//
// Destructive operations keep their 0.10.0 decisions and Strict keeps asking
// for anything it does not list.
import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {gitOutputCases} from './git-output-cases.mjs';
import {gitDiffRepositoryPathCases, gitRepositoryPathCases, gitTreeRepositoryPathCases} from './git-repository-path-cases.mjs';
import {gitGateRebaseCases} from './git-gate-rebase-cases.mjs';
import {archiveOutputChanged, gitArchiveOutputCases} from './git-archive-output-cases.mjs';
import {gitVersionControlCases, versionControlChanged} from './git-version-control-cases.mjs';
import {splitCaseFiles} from './fixture-files.mjs';
import {gitGateStashCases} from './git-gate-stash-cases.mjs';
import {gitRemoteRefDeletionCases} from './git-remote-ref-deletion-cases.mjs';
import {gitMergeTreePrefixCases} from './git-merge-tree-prefix-cases.mjs';

export const revision = ['0.10.0', '0.11.0'];
export const outputRevision = '0.12.0';
export const editorRevision = '0.12.1';
export const repositoryPathRevision = '0.12.2';
export const treeRepositoryPathRevision = '0.12.3';
export const gateRebaseRevision = '0.12.4';
export const archiveOutputRevision = '0.12.5';
export const versionControlRevision = '0.13.0';
export const noIndexStatRevision = '0.13.1';
export const diffRepositoryPathRevision = '0.13.2';
export const gateStashRevision = '0.13.3';
export const remoteRefDeletionRevision = '0.13.4';
export const mergeTreePrefixRevision = '0.13.5';
const split = value => value.split(' ');
const everyday = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const always = {loose: 'ask', recommended: 'ask', strict: 'ask'};
const dataLoss = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const git = {domain: 'argv', executable: 'git'};

// Network commands that download without publishing anything.
export const networkRead = split('fetch pull ls-remote clone fetch-pack backfill');
// 0.10.0 rules whose Recommended decision moves from Ask to Allow.
export const relaxed = split('network-remote-show network-remote-update network-submodule-update network-submodule-add network-submodule-sync base-rebase');

const one = names => ({one_of: names});
const tokens = (id, prefix, anyOf, decision, reason) => ({
  id, conditions: {...git, arguments: {kind: 'risk_tokens', prefix, any_of: anyOf}}, reason, decision, invocation: 'git'});
const command = (id, values, decision, reason) => ({
  id, conditions: {...git, arguments: {kind: 'prefix', values}}, reason, decision, invocation: 'git'});
const option = name => [name, {prefix: `${name}=`}];

const diffFamily = split('log show diff diff-tree diff-index diff-files range-diff whatchanged stash format-patch cat-file');
const remoteFamily = split('fetch pull ls-remote clone fetch-pack archive push send-pack');
// Configuration keys whose values Git runs as programs, loads as more
// configuration, or use to redirect or authenticate remote access.
const executingKeys = [
  'alias\\..+', 'include\\..+', 'includeif\\..+', 'sequence\\.editor', 'diff\\.external',
  'core\\.(?:hookspath|sshcommand|pager|editor|fsmonitor|gitproxy|askpass|worktree|attributesfile)',
  '(?:uploadpack|receivepack|protocol|credential|url|gpg|filter|pager|http|browser|instaweb)\\..+',
  'safe\\.directory', 'interactive\\.difffilter', 'web\\.browser',
  '.+\\.(?:command|cmd|driver|program|textconv|clean|smudge|process|helper|uploadpack|receivepack|proxy)',
].join('|');

export const addedRules = [
  {id: 'network-read', conditions: {...git, arguments: {kind: 'any'}},
    reason: 'Download from a remote without publishing; Strict reviews remote access.',
    decision: everyday, invocation: 'git', command_set: 'network-read'},
  tokens('remote-program', [one(remoteFamily)],
    ['--upload-pack', '--receive-pack', '--exec'].map(name => ({prefix: name})), always,
    'Review options that run a program for the remote side of a transfer.'),
  tokens('repository-template-or-configuration', [one(split('clone init'))],
    ['-u', '-c', {prefix: '--template'}, {prefix: '--config'}], always,
    'Review templates and configuration that can install hooks or commands in a new repository.'),
  tokens('external-diff-program', [one(diffFamily)], [...option('--ext-diff'), ...option('--textconv')], always,
    'Review diff options that run configured external programs.'),
  tokens('grep-pager', [one(['grep'])], ['-O', {prefix: '--open-files-in-pager'}], always,
    'Review grep options that open results in another program.'),
  tokens('outside-repository-read', [one(split('diff grep blame annotate'))], ['--no-index', {prefix: '--contents'}], always,
    'Review reads of files outside the repository.'),
  tokens('file-output', [one(diffFamily)], option('--output'), always,
    'Review output written to an arbitrary file.'),
  tokens('archive-output', [one(['archive'])], ['-o', {prefix: '--output'}], always,
    'Review archives written to an arbitrary file.'),
  tokens('configuration-execution', ['config'], [{regex: `(?i)(?:${executingKeys})(?:=.*)?`}], always,
    'Review configuration keys that run programs, load configuration or redirect remote access.'),
  tokens('rebase-execution', ['rebase'],
    [{regex: '-[A-Za-z0-9]*[xis][A-Za-z0-9]*'}, ...option('--exec'), '--interactive', ...option('--strategy')], always,
    'Review rebases that run commands, open an editor or use an external merge strategy.'),
  tokens('external-strategy-pull', ['pull'], [{regex: '-[A-Za-z0-9]*s[A-Za-z0-9]*'}, ...option('--strategy')], always,
    'Review pulls that use an external merge strategy.'),
  tokens('forced-fetch', [one(split('fetch pull'))],
    [...option('--force'), {regex: '-[A-Za-z0-9]*f[A-Za-z0-9]*'}, {regex: '\\+.+:.+'}], dataLoss,
    'Review fetches that can overwrite local branches.'),
  tokens('forced-submodule-update', ['submodule', 'update'], [...option('--force'), {regex: '-[A-Za-z0-9]*f[A-Za-z0-9]*'}], dataLoss,
    'Review submodule updates that discard local changes.'),
  command('bisect-run', ['bisect', 'run'], always, 'Review bisect runs, which execute a command at each step.'),
  command('git-shell', ['shell'], always, 'Review the restricted login shell, which runs commands.'),
];

// Destructive-option checks see `-rf` and `--force-with-lease=main` as the
// options they contain. Option values that happen to contain the letter can
// also ask; that errs toward review.
function harden(token) {
  if (typeof token !== 'string') return [token];
  if (/^--[A-Za-z0-9-]+$/.test(token)) return option(token);
  if (/^-[A-Za-z0-9]$/.test(token)) return [{regex: `-[A-Za-z0-9]*${token[1]}[A-Za-z0-9]*`}];
  return [token];
}

export async function gitAllowByDefaultPack() {
  const pack = JSON.parse(await readFile(new URL(`../packs/canonic/git/${revision[0]}/pack.yml`, import.meta.url)));
  const rule = id => pack.rules.find(entry => entry.id === id);
  rule('baseline-0').decision = {...everyday};
  for (const id of relaxed) rule(id).decision.recommended = 'allow';
  const network = pack.command_sets['baseline-1'];
  pack.command_sets['network-read'] = Object.fromEntries(networkRead.map(name => [name, `net-${name}`]));
  for (const name of networkRead) delete network[name];
  for (const entry of pack.rules)
    if (entry.conditions.arguments?.kind === 'risk_tokens')
      entry.conditions.arguments.any_of = entry.conditions.arguments.any_of.flatMap(harden);
  const after = pack.rules.findIndex(entry => entry.id === 'baseline-3');
  pack.rules.splice(after + 1, 0, structuredClone(addedRules[0]));
  pack.rules.push(...structuredClone(addedRules.slice(1)));
  pack.version = revision[1];
  return pack;
}

const allowed = ['allow', 'allow', 'ask'];
const reviewed = ['ask', 'ask', 'ask'];
const lossy = ['ask', 'ask', 'deny'];
const pushed = ['allow', 'ask', 'ask'];

// 0.10.0 fixtures whose expectation changes, with the reason. Every other
// earlier fixture keeps its expectation.
export const changed = {
  // Unlisted options of read-only commands are routine.
  'inspection-show-unknown-loose': 'allow',
  'inspection-show-unknown-recommended': 'allow',
  'merge-tree-unknown-option-loose': 'allow',
  'merge-tree-unknown-option-recommended': 'allow',
  'merge-tree-stdin-loose': 'allow',
  'merge-tree-stdin-recommended': 'allow',
  'merge-tree-stdin-nul-loose': 'allow',
  'merge-tree-stdin-nul-recommended': 'allow',
  'merge-tree-write-tree-command-loose': 'allow',
  'merge-tree-write-tree-command-recommended': 'allow',
  // Network reads, rebase and submodule updates are everyday work in Recommended.
  'fetch-recommended': 'allow',
  'rebase-recommended': 'allow',
  'submodule-init-recommended': 'allow',
};

const added = [
  // Everyday local work that 0.10.0 asked for.
  ['commit-trailer', 'commit --trailer Acked-by:Acme -m fix', allowed],
  ['log-new-option', 'log --some-future-option', allowed],
  ['worktree-add', 'worktree add ../acme-feature feature', allowed],
  ['config-user', 'config user.name Acme', allowed],
  ['config-global-user', 'config --global user.email dev@example.com', allowed],
  // Read-only configuration forms are allowed in every profile.
  ['config-list', 'config --list', ['allow', 'allow', 'allow']],
  ['config-read-remote', 'config --get remote.origin.url', ['allow', 'allow', 'allow']],
  ['config-read-aliases', 'config --get-regexp alias', ['allow', 'allow', 'allow']],
  ['bisect-start', 'bisect start', allowed],
  ['archive-stdout', 'archive HEAD', allowed],
  ['format-patch-directory', 'format-patch -o patches main', allowed],
  ['rebase', 'rebase origin/main', allowed],
  ['rebase-continue', 'rebase --continue', allowed],
  ['merge-no-ff', 'merge --no-ff feature', allowed],
  // Network reads.
  ['fetch', 'fetch origin', allowed],
  ['fetch-prune', 'fetch --prune origin', allowed],
  ['fetch-branch', 'fetch origin main', allowed],
  ['pull-rebase', 'pull --rebase origin main', allowed],
  ['clone', 'clone https://example.com/acme/repo.git', allowed],
  ['remote-show', 'remote show origin', allowed],
  ['remote-update', 'remote update', allowed],
  ['submodule-update', 'submodule update --init --recursive', allowed],
  ['submodule-update-remote', 'submodule update --remote', allowed],
  ['ls-remote-branch', 'ls-remote --heads origin feature-x', allowed],
  ['ls-remote-combined-worktree', '-C .gate/repos/public ls-remote --heads origin Fix-PR-Skill-Without-Local-Tools', allowed],
  ['ls-remote-no-pager', '--no-pager ls-remote origin', allowed],
  ['ls-remote-default', 'ls-remote', allowed],
  ['ls-remote-tags', 'ls-remote -t --refs origin', allowed],
  ['ls-remote-symref', 'ls-remote --symref origin HEAD', allowed],
  ['ls-remote-sort', 'ls-remote --sort=-v:refname --tags origin', allowed],
  ['ls-remote-url', 'ls-remote https://example.com/acme/repo.git', allowed],
  ['ls-remote-server-option', 'ls-remote -o trace origin', allowed],
  // Publishing keeps asking in Recommended.
  ['push', 'push origin feature-x', pushed],
  ['push-upstream', 'push -u origin feature-x', pushed],
  // Programs run through options or configuration.
  ['ls-remote-upload-pack', 'ls-remote --upload-pack=/tmp/helper origin', reviewed],
  ['ls-remote-upload-pack-separate', 'ls-remote --upload-pack /tmp/helper origin', reviewed],
  ['ls-remote-upload-pack-after-remote', 'ls-remote origin --upload-pack=/tmp/helper', reviewed],
  ['ls-remote-exec', 'ls-remote --exec=/tmp/helper origin', reviewed],
  ['fetch-upload-pack', 'fetch --upload-pack=/tmp/helper origin', reviewed],
  ['push-receive-pack', 'push --receive-pack=/tmp/helper origin main', reviewed],
  ['archive-exec', 'archive --remote=origin --exec=/tmp/helper HEAD', reviewed],
  ['clone-upload-pack', 'clone -u /tmp/helper https://example.com/acme/repo.git', reviewed],
  ['clone-template', 'clone --template=/tmp/template https://example.com/acme/repo.git', reviewed],
  ['clone-config', 'clone -c core.hooksPath=/tmp/hooks https://example.com/acme/repo.git', reviewed],
  ['clone-config-long', 'clone --config=core.sshCommand=helper https://example.com/acme/repo.git', reviewed],
  ['init-template', 'init --template=/tmp/template', reviewed],
  ['log-ext-diff', 'log -p --ext-diff', reviewed],
  ['show-textconv', 'show --textconv HEAD:README.md', reviewed],
  ['grep-pager-long', 'grep --open-files-in-pager=less Acme', reviewed],
  ['config-alias', 'config alias.st status', reviewed],
  ['config-ssh-command', 'config core.sshCommand helper', reviewed],
  ['config-hooks-path', 'config core.hooksPath /tmp/hooks', reviewed],
  ['config-include', 'config --add include.path /tmp/acme.inc', reviewed],
  ['config-credential-helper', 'config set credential.helper store', reviewed],
  ['config-url-rewrite', 'config url.https://example.com/.insteadOf origin', reviewed],
  ['config-filter', 'config filter.acme.clean helper', reviewed],
  // The key check cannot tell a read from a write, so reading these keys asks.
  ['config-read-hooks', 'config --get core.hooksPath', reviewed],
  ['rebase-exec-short', 'rebase -x make origin/main', reviewed],
  ['rebase-exec-long', 'rebase --exec=make origin/main', reviewed],
  ['rebase-interactive', 'rebase -i HEAD~3', reviewed],
  ['rebase-strategy', 'rebase -s ours main', reviewed],
  ['pull-strategy', 'pull -s ours origin main', reviewed],
  ['pull-strategy-equals', 'pull --strategy=ours origin main', reviewed],
  ['merge-strategy-equals', 'merge --strategy=octopus a b', reviewed],
  ['merge-strategy-attached', 'merge -sours feature', reviewed],
  ['bisect-run', 'bisect run make test', reviewed],
  ['shell', 'shell -c ls', reviewed],
  // Reads and writes outside the repository.
  ['grep-no-index', 'grep --no-index secret /tmp/acme', reviewed],
  ['blame-contents', 'blame --contents /tmp/acme README.md', reviewed],
  ['log-output', 'log --output=/tmp/acme.log', reviewed],
  ['archive-output-short', 'archive -o /tmp/acme.tar HEAD', reviewed],
  ['archive-output-long', 'archive --output=/tmp/acme.tar HEAD', reviewed],
  // Git options before the subcommand match no form.
  ['config-option', '-c core.pager=helper log', reviewed],
  ['git-dir', '--git-dir=/tmp/acme log', reviewed],
  // Destructive forms keep their decisions, including clusters and attached values.
  ['rm-cluster', 'rm -rf build', lossy],
  ['branch-cluster', 'branch -Df feature', lossy],
  ['checkout-cluster', 'checkout -qf main', lossy],
  ['push-lease-equals', 'push --force-with-lease=main origin main', lossy],
  ['commit-hook-bypass-cluster', 'commit -an -m fix', reviewed],
  ['fetch-force', 'fetch -f origin main:main', lossy],
  ['fetch-forced-refspec', 'fetch origin +main:main', lossy],
  ['submodule-update-force', 'submodule update --force', lossy],
  ['reset-hard', 'reset --hard HEAD~1', lossy],
  ['clean', 'clean -fd', lossy],
];

export async function gitAllowByDefaultCases() {
  const {cases} = JSON.parse(await readFile(new URL(`../packs/canonic/git/${revision[0]}/cases.json`, import.meta.url)));
  const next = cases.map(row => row.name in changed ? {...row, expected: changed[row.name]} : row);
  for (const [name, text, decisions] of added)
    ['loose', 'recommended', 'strict'].forEach((profile, index) => next.push({
      name: `everyday-${name}-${profile}`, profile, argv: ['git', ...split(text)], expected: decisions[index]}));
  return next;
}

const readme = `# Git permissions ${revision[1]}

Requires Shield \`>=0.20.0, <1.0.0\`.

Command coverage follows [${revision[0]}](../${revision[0]}/README.md). This release
allows everyday Git use by default and reviews the forms that can cause harm.

## What changes

- **Local commands and options:** Loose and Recommended allow commands and options
  the pack does not list, such as \`commit --trailer\` or a new \`log\` display option.
  Strict still asks for anything it does not list.
- **Network reads:** Recommended allows \`fetch\`, \`pull\`, \`ls-remote\`, \`clone\`,
  \`remote show\`, \`remote update\` and \`submodule update\`/\`add\`/\`sync\`, including
  for URLs. Strict asks.
- **Rebase:** Recommended allows \`rebase\`; \`-i\`, \`-x\`/\`--exec\` and \`-s\`/\`--strategy\` ask.

## What still asks

In every profile:

- Options that run a program for a transfer: \`--upload-pack\`, \`--receive-pack\`,
  \`--exec\`, and \`clone -u\`.
- \`clone\`/\`init\` with \`--template\`, \`-c\` or \`--config\`.
- \`--ext-diff\`, \`--textconv\` and \`grep -O\`/\`--open-files-in-pager\`.
- \`git config\` keys that run programs, load configuration or redirect remote
  access, such as \`alias.*\`, \`core.sshCommand\`, \`core.hooksPath\`, \`include.path\`,
  \`credential.helper\`, \`url.*.insteadOf\` and \`filter.*\`. Ordinary keys such as
  \`user.name\` are allowed. Reading one of these keys, as in
  \`git config --get core.hooksPath\`, also asks; \`git config --list\` does not.
- \`diff\`/\`grep --no-index\`, \`blame --contents\`, \`--output\` and \`archive -o\`.
- \`pull\`/\`merge\`/\`cherry-pick\`/\`revert\` with an external merge strategy, \`bisect run\`
  and \`git shell\`.
- Git options before the subcommand other than \`-C\`, \`--no-pager\` and \`-P\`, such as
  \`-c\` and \`--git-dir\`.

In Recommended, as in ${revision[0]}: \`push\`; destructive operations such as
\`reset --hard\`, \`clean\`, forced checkout, switch, branch, tag, \`rm\` and \`mv\`, stash drops,
ref and reflog deletion; forced fetch refspecs and \`submodule update --force\`; history
rewrites such as \`commit --amend\`; and administration commands. Strict refuses the
destructive operations.

Destructive-option checks match short-option clusters such as \`rm -rf\` and
\`--option=value\` spellings such as \`--force-with-lease=main\`.

## Limits

The pack matches arguments, not repository state. It cannot tell whether a remote
name is configured, what a hook does or whether a path leaves the project. Changing
remotes or executing configuration asks, so a remote cannot be redirected silently.
Environment variables such as \`GIT_SSH_COMMAND\` need host enforcement.

Generate with \`node scripts/build-git-allow-by-default.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/git-allow-by-default.test.mjs\`.
`;

export async function gitScopedOutputPack() {
  const pack = await gitAllowByDefaultPack();
  pack.version = outputRevision;
  pack.capabilities.push('access-paths-v1', 'location-v1', 'preconditions-v1');
  pack.capabilities.sort();
  const rule = pack.rules.find(rule => rule.id === 'file-output');
  const modeled = split('log show diff diff-tree diff-index whatchanged');
  rule.conditions.arguments.prefix = [one(diffFamily.filter(name => !modeled.includes(name)))];
  const targets = {action: 'write', all: {
    within: {root: 'write'},
    exclude: ['.git', '.gate', '.shield', '.config/shield'].map(path => ({root: 'write', path})),
  }};
  pack.preconditions = outputScopes(pack, targets);
  return pack;
}

// Preconditions do not follow shared invocation routing, so the output scope
// gate is repeated for every leading form the invocation group declares.
function outputScopes(pack, targets) {
  const modeled = split('log show diff diff-tree diff-index whatchanged');
  const forms = pack.invocations.git.segments.reduce(
    (prefixes, segment) => prefixes.flatMap(prefix => segment.map(part => [...prefix, ...part])), [[]]);
  return forms.map((prefix, index) => ({
    id: `file-output-scope-${index}`,
    conditions: {...git, arguments: {kind: 'risk_tokens', prefix: [...prefix, one(modeled)], any_of: option('--output')}},
    requires_any: [{targets}],
    on_unmet: {decision: 'ask', message: 'Use a verified writable destination for Git output or ask for approval.'},
  }));
}

// 0.12.1: `-c core.editor=true` is the usual way to skip the editor in
// `rebase --continue` and commits. `:` makes Git skip the editor and `true`
// resolves through PATH like any configured editor, so these exact settings
// add no effect of their own and take the decision of the command they
// precede. Any other value, key or second `-c` still matches no form and asks.
export const noopEditors = ['core.editor=true', 'core.editor=:', 'sequence.editor=true', 'sequence.editor=:'];
export async function gitNoopEditorPack() {
  const pack = await gitScopedOutputPack();
  pack.version = editorRevision;
  pack.invocations.git.segments.push([[], ...noopEditors.map(setting => ['-c', setting])]);
  pack.preconditions = outputScopes(pack, pack.preconditions[0].requires_any[0].targets);
  return pack;
}

const allowedRow = ['allow', 'allow', 'ask'];
// Observed 2026-11-19: `git -C .gate/repos/public -c core.editor=true rebase --continue`
// asked under 0.12.0 because no form matched the leading `-c`.
export const editorCases = [
  ['rebase-continue', ['-c', 'core.editor=true', 'rebase', '--continue'], allowedRow],
  ['rebase-continue-colon', ['-c', 'core.editor=:', 'rebase', '--continue'], allowedRow],
  ['rebase-continue-sequence', ['-c', 'sequence.editor=true', 'rebase', '--continue'], allowedRow],
  ['rebase-continue-pager', ['--no-pager', '-c', 'sequence.editor=:', 'rebase', '--continue'], allowedRow],
  ['rebase-upstream', ['-c', 'core.editor=true', 'rebase', 'origin/main'], allowedRow],
  // The command after the setting keeps its own review or refusal. Shield
  // releases before the no-op editor output model cannot verify an inside
  // destination after the setting either, so only refusals are fixed here.
  ['rebase-interactive', ['-c', 'core.editor=true', 'rebase', '-i', 'HEAD~3'], reviewed],
  ['rebase-exec', ['-c', 'sequence.editor=:', 'rebase', '-x', 'make', 'origin/main'], reviewed],
  ['reset-hard', ['-c', 'core.editor=true', 'reset', '--hard', 'HEAD~1'], lossy],
  ['push', ['-c', 'core.editor=true', 'push', 'origin', 'feature-x'], pushed],
  ['output-outside', ['-c', 'core.editor=true', 'diff', '--output', '../review.diff'], reviewed],
  ['output-policy', ['-c', 'core.editor=true', 'show', '--output', '.shield/config.yml'], reviewed],
  // Editors that run a program, other spellings and other settings ask.
  ['editor-program', ['-c', 'core.editor=vim', 'rebase', '--continue'], reviewed],
  ['editor-script', ['-c', 'core.editor=true; sh acme.sh', 'rebase', '--continue'], reviewed],
  ['editor-uppercase-value', ['-c', 'core.editor=TRUE', 'rebase', '--continue'], reviewed],
  ['editor-attached', ['-ccore.editor=true', 'rebase', '--continue'], reviewed],
  ['editor-config-env', ['--config-env=core.editor=EDITOR', 'rebase', '--continue'], reviewed],
  ['editor-then-pager', ['-c', 'core.editor=true', '-c', 'core.pager=helper', 'log'], reviewed],
  ['pager-setting', ['-c', 'core.pager=helper', 'log'], reviewed],
];

export function gitNoopEditorCases() {
  return [...gitOutputCases(), ...editorCases.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `noop-editor-${name}-${profile}`, profile, argv: ['git', ...argv], expected: decisions[index]})))];
}

function repositoryPathRules(command, reason, {forbid, ...options}) {
  const selectors = ['--git-dir', '--work-tree'];
  const grammar = {
    kind: 'options', prefix: [command],
    leading: {flags: ['--no-pager', '-P'], short_clusters: false,
      values: selectors.map(name => ({name, repeat: 'forbid', match: {regex: '[^-\\x00\\r\\n][^\\x00\\r\\n]*'}}))},
    ...options,
    operands: true, unknown_options: 'skip', long_abbreviations: true,
    require_any: selectors, ...(forbid && {forbid}),
  };
  const path = {within: {root: 'project'},
    exclude: ['.shield', '.config/shield', '.codex', '.claude', '.aws', '.ssh', '.env']
      .map(path => ({root: 'project', path}))};
  return [{
    id: `${command}-repository-paths`, decision: everyday, reason,
    conditions: {...git, cwd: {within: {root: 'project'}}, arguments: grammar},
    requirements: {argument_paths: {grammar,
      options: Object.fromEntries(selectors.map(name => [name, {path}]))}},
    on_unmet: {decision: 'ask', message: 'Use repository paths inside the project or ask for approval.'},
  }, {
    id: `${command}-gitfile`, decision: always,
    reason: 'Review a Git directory selector that names a file, which can point to another repository.',
    conditions: {...git, cwd: {within: {root: 'project'}}, arguments: grammar,
      argument_paths: {grammar: {...grammar, require_all: ['--git-dir']},
        options: {'--git-dir': {path, kind: 'file'}}}},
  }];
}

export async function gitRepositoryPathPack() {
  const pack = await gitNoopEditorPack();
  pack.version = repositoryPathRevision;
  pack.engines.shield = '>=0.58.0, <1.0.0';
  pack.capabilities = [...new Set([...pack.capabilities, 'argument-paths-v1',
    'argument-path-file-kind-v1', 'requirements-v1', 'unknown-options-v1',
    'option-abbreviations-v1'])].sort();
  pack.rules.push(...repositoryPathRules('log',
    'Inspect Git history with explicit repository paths inside the project.', {
      flags: ['--ext-diff', '--textconv'], values: ['--output'],
      forbid: ['--ext-diff', '--textconv', '--output'],
    }));
  return pack;
}

export function gitRepositoryPathFixtureCases() {
  return [...gitNoopEditorCases(), ...gitRepositoryPathCases()];
}

export async function gitTreeRepositoryPathPack() {
  const pack = await gitRepositoryPathPack();
  pack.version = treeRepositoryPathRevision;
  pack.rules.push(...repositoryPathRules('ls-tree',
    'List entries in a Git tree with explicit repository paths inside the project.', {
      flags: ['-d', '-r', '-t', '-z', '-l', '--long', '--name-only', '--name-status',
        '--object-only', '--full-name', '--full-tree'],
      values: ['--format'], optional_values: ['--abbrev'],
    }));
  return pack;
}

export function gitTreeRepositoryPathFixtureCases() {
  return [...gitRepositoryPathFixtureCases(), ...gitTreeRepositoryPathCases()];
}

export async function gitGateRebasePack() {
  const pack = await gitTreeRepositoryPathPack();
  pack.version = gateRebaseRevision;
  pack.capabilities.push('agent-outputs-v1');
  pack.capabilities.sort();
  const prefix = ['-C', '.gate/repos/public', 'rebase', '--onto'];
  const projectRoot = {root: 'project'};
  pack.rules.push({
    id: 'gate-public-rebase-onto', decision: everyday,
    reason: 'Rebase onto a local revision in the public repository of a Gate checkout.',
    conditions: {...git, arguments: {kind: 'prefix', values: prefix}},
    requirements: {
      cwd: {exact: projectRoot},
      arguments: {kind: 'sequence', prefix, rest: {
        kind: 'each', match: {regex: '[^-\\x00-\\x20\\x7f][^\\x00-\\x20\\x7f]*'}, min: 1, max: 3,
      }},
      argument_paths: {
        grammar: {kind: 'options', prefix: ['rebase'],
          leading: {flags: [], values: ['-C']},
          flags: [], values: ['--onto'], operands: true},
        options: {'-C': {path: {
          within: projectRoot,
          exclude: ['.shield', '.config/shield', '.codex', '.claude', '.aws', '.ssh', '.env']
            .map(path => ({root: 'project', path})),
        }}},
      },
    },
    on_unmet: {decision: 'ask',
      message: 'Use the project root, an in-project Gate repository and positional revisions after --onto.'},
    agents: {codex: {prefixes: [['git', ...prefix]]}},
  });
  return pack;
}

export function gitGateRebaseFixtureCases() {
  return [...gitTreeRepositoryPathFixtureCases(), ...gitGateRebaseCases()];
}

// 0.12.5: `git archive -o FILE` writes committed content to FILE. An approved
// writable destination outside repository and Shield metadata takes the
// everyday decision; anything the grammar cannot place keeps the review.
const archiveRemote = ['--remote', '--exec', '--add-file'];
export async function gitArchiveOutputPack() {
  const pack = await gitGateRebasePack();
  pack.version = archiveOutputRevision;
  const grammar = {
    kind: 'options', prefix: ['archive'], leading: {flags: ['--no-pager', '-P'], values: []},
    flags: ['-l', '--list', '-v', '--verbose', '--worktree-attributes'],
    values: ['-o', '--output', '--format', '--prefix', '--add-virtual-file', '--mtime', ...archiveRemote],
    operands: true, unknown_options: 'skip', require_any: ['-o', '--output'], forbid: archiveRemote,
  };
  const path = {within: {root: 'write'},
    exclude: ['.git', '.gate', '.shield', '.config/shield'].map(name => ({root: 'write', path: name}))};
  // A review rule always outranks a checked allowance, so output forms move to
  // preconditions, as `--output` did in 0.12.0: `archive` keeps its everyday
  // decision once every destination is placed in the write roots.
  pack.rules = pack.rules.filter(entry => entry.id !== 'archive-output');
  // Preconditions do not follow shared invocation routing, so repeat the gate
  // for every leading form the invocation group declares.
  const forms = pack.invocations.git.segments.reduce(
    (prefixes, segment) => prefixes.flatMap(prefix => segment.map(part => [...prefix, ...part])), [[]]);
  pack.preconditions.push(...forms.map((prefix, index) => ({
    id: `archive-output-scope-${index}`,
    conditions: {...git, arguments: {kind: 'risk_tokens', prefix: [...prefix, 'archive'],
      any_of: ['-o', {prefix: '--output'}]}},
    requires_any: [{argument_paths: {grammar, options: {'-o': {path}, '--output': {path}}}}],
    on_unmet: {decision: 'ask',
      message: 'Write the archive inside the project or a temporary folder, outside .git and Shield state, or ask for approval.'},
  })));
  // `--git-dir` selects the repository while the working folder and the paths
  // resolved from it stay the same. Shield 0.66 drops it only when its value is
  // an existing folder inside the working folder whose repository data stays
  // there; `--work-tree` drops only when it names the working folder itself.
  pack.directory_options.push(
    {executable: 'git', option: '--git-dir', paths: 'selector'},
    {executable: 'git', option: '--work-tree', paths: 'unchanged'});
  // 0.66.1 keeps `git -C DIR --git-dir=…` deciding through the repository-path rules.
  pack.engines.shield = '>=0.66.1, <1.0.0';
  return pack;
}

export function gitArchiveOutputFixtureCases() {
  const cases = gitGateRebaseFixtureCases().map(item => {
    const base = item.name.slice(0, -(item.profile.length + 1));
    const decisions = archiveOutputChanged.get(base);
    return decisions ? {...item, expected: decisions[['loose', 'recommended', 'strict'].indexOf(item.profile)]} : item;
  });
  return [...cases, ...gitArchiveOutputCases()];
}

// 0.13.0: an agent cannot work without version control. Amending the last
// commit replaces a commit the reflog keeps, a plain push only fast-forwards
// a remote branch, and a leased push of a named branch other than main or
// master rewrites only that branch, so all three are everyday work; Strict
// reviews them. The Gate pack decides the same operations the same way.
// Shared with the Gate pack: a destination naming main or master, or a source
// that names no branch (HEAD, @), keeps the leased rewrite under review.
// Git resolves `heads/main` under refs/ as well.
export const protectedBranch = '(?:(?:refs/)?heads/)?(?:main|master)';
export const protectedRefspec = `\\+?(?:[^:]*:)?(?:${protectedBranch}|HEAD|@)`;
// Git accepts any unambiguous prefix of a long option, so each push check
// matches the abbreviations too. `--force-` prefixes are leased forms the lease
// grammar does not declare, so an abbreviated lease stays under review.
const abbreviated = (name, from) => ({regex: `${name.slice(0, from)}${[...name.slice(from)]
  .reduceRight((rest, letter) => `(?:${letter.replace('-', '\\-')}${rest})?`, '')}(?:=.*)?`});
const leaseTokens = [...option('--force-with-lease'), ...option('--force-if-includes'),
  {regex: '--force-[a-z-]*(?:=.*)?'}];
const forcedAbbreviations = [abbreviated('--force', 5), abbreviated('--delete', 4),
  abbreviated('--mirror', 4), abbreviated('--prune', 5)];
const programAbbreviations = [abbreviated('--receive-pack', 6), abbreviated('--upload-pack', 5),
  abbreviated('--exec', 5)];
export async function gitVersionControlPack() {
  const pack = await gitArchiveOutputPack();
  pack.version = versionControlRevision;
  pack.capabilities = [...new Set([...pack.capabilities, 'negated-selectors-v1'])].sort();
  const rule = id => pack.rules.find(entry => entry.id === id);
  // A token scan can only review, so `commit --amend` loses its scan and
  // takes the everyday decision of other commit options.
  pack.rules = pack.rules.filter(entry => entry.id !== 'review-commit-amend');
  // Publishing leaves the administration set for its own everyday rule.
  delete pack.command_sets['baseline-1'].push;
  pack.command_sets.publish = {push: 'pub-push'};
  const at = pack.rules.findIndex(entry => entry.id === 'network-read');
  pack.rules.splice(at + 1, 0, {id: 'publish', conditions: {...git, arguments: {kind: 'any'}},
    reason: 'Publish commits to a remote; forced, deleting and leased rewrites of main or master are reviewed separately.',
    decision: {...everyday}, invocation: 'git', command_set: 'publish'});
  const forced = rule('forced-or-deleting-push');
  const leases = new Set(leaseTokens.map(token => JSON.stringify(token)));
  forced.conditions.arguments.any_of = [...forced.conditions.arguments.any_of
    .filter(token => !leases.has(JSON.stringify(token))), ...forcedAbbreviations];
  forced.reason = 'Review forced, deleting and mirroring pushes; Strict refuses them.';
  rule('remote-program').conditions.arguments.any_of.push(...programAbbreviations);
  // A leased push keeps its everyday decision only when every operand names a
  // remote or a branch other than main or master. Preconditions do not follow
  // shared invocation routing, so the gate repeats for every leading form.
  const grammar = {
    kind: 'options', prefix: ['push'],
    leading: {flags: ['--no-pager', '-P'], values: [{name: '-c', match: {one_of: noopEditors}}]},
    flags: ['-u', '--set-upstream', '-v', '--verbose', '-q', '--quiet', '-n', '--dry-run', '--porcelain',
      '--atomic', '--no-atomic', '--follow-tags', '--progress', '--force-if-includes', '--no-force-if-includes',
      '--no-verify', '--verify', '--all', '--branches', '--mirror', '--tags', '--prune'],
    values: ['-o', '--push-option', '--repo', '--recurse-submodules'],
    // `--signed` takes only an attached value, so a following word is a refspec.
    optional_values: ['--force-with-lease', '--signed'],
    // Shield skips unknown options only beside unchecked operands, so an
    // undeclared option leaves the leased push under review.
    operands: {match: {not: {regex: protectedRefspec}}, min: 2},
    // These push refs no operand names: every branch, every ref or every tag.
    forbid: ['--all', '--branches', '--mirror', '--tags'],
  };
  const forms = pack.invocations.git.segments.reduce(
    (prefixes, segment) => prefixes.flatMap(prefix => segment.map(part => [...prefix, ...part])), [[]]);
  pack.preconditions.push(...forms.map((prefix, index) => ({
    id: `leased-push-branch-${index}`,
    conditions: {...git, arguments: {kind: 'risk_tokens', prefix: [...prefix, 'push'], any_of: leaseTokens}},
    requires_any: [{arguments: grammar}],
    on_unmet: {decision: {...dataLoss},
      message: 'A leased push rewrites a remote branch: name the remote and a branch other than main or master, or ask for approval.'},
  })));
  return pack;
}

export function gitVersionControlFixtureCases() {
  const cases = gitArchiveOutputFixtureCases().map(item => {
    const base = item.name.slice(0, -(item.profile.length + 1));
    const decisions = versionControlChanged.get(base);
    return decisions ? {...item, expected: decisions[['loose', 'recommended', 'strict'].indexOf(item.profile)]} : item;
  });
  return [...cases, ...gitVersionControlCases()];
}

const versionControlReadme = `# Git permissions ${versionControlRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

An agent cannot work without version control, so Loose and Recommended allow
the everyday Git work that changes history or a remote:

- \`git commit --amend\`, which replaces the last commit; the reflog keeps the
  original.
- \`git push\`, including to \`main\`. A plain push only fast-forwards the
  remote branch.
- \`git push --force-with-lease\` when every operand names the remote or a
  branch other than \`main\` or \`master\`, as in
  \`git push --force-with-lease origin feature-x\` or
  \`git push --force-with-lease origin HEAD:feature-x\`. \`--force-if-includes\`
  and \`-u\` may accompany it.

Strict asks for all three. The Gate pack decides the same operations the same
way.

A leased push asks in Loose and Recommended, and Strict refuses it, when it
rewrites \`main\` or \`master\` (also as \`heads/main\`, \`refs/heads/main\` or a
\`SOURCE:main\` refspec), names no branch (\`HEAD\`, \`@\`, or only the remote),
uses \`--all\`, \`--branches\`, \`--mirror\` or \`--tags\`, or has an option the
check does not know, including an abbreviated \`--force-…\`. \`--force\`, \`-f\`,
\`+refspec\`, \`--delete\`, \`:branch\`, \`--mirror\` and \`--prune\` keep their own
review, as do \`--receive-pack\`, \`--upload-pack\` and \`--exec\`, each also in the
abbreviations Git accepts, such as \`--del\` or \`--rece\`. \`commit --no-verify\`
and \`-n\` still ask.

The check reads the command, not Git's configuration: a remote whose
\`remote.<name>.push\` setting maps a branch onto \`main\` is not visible to it.
Changing that setting is itself reviewed only where Git's configuration rules
review it.

Other commands follow [${archiveOutputRevision}](../${archiveOutputRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${versionControlRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-version-control.test.mjs\`.
`;

const outputReadme = `# Git permissions ${outputRevision}

Requires Shield \`>=0.20.0, <1.0.0\`.

Command coverage and other decisions follow [${revision[1]}](../${revision[1]}/README.md).

With Git output target support in Shield, Loose and Recommended allow
\`--output\` on \`diff\`, \`show\`, \`log\`, \`diff-tree\`, \`diff-index\` and
\`whatchanged\` when all destinations are within the writable scope. In native
agent integrations this includes verified system temporary directories.
Git, Gate and Shield metadata directories are excluded. An unverified or
excluded destination asks in every profile. Strict reviews file output, as
do older clients without the target model. Archive output and other output
modes follow the existing review rules.

Generate with \`node scripts/build-git-allow-by-default.mjs ${outputRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-scoped-output.test.mjs\`.
`;

const editorReadme = `# Git permissions ${editorRevision}

Requires Shield \`>=0.20.0, <1.0.0\`.

Command coverage and other decisions follow [${outputRevision}](../${outputRevision}/README.md).

A leading \`-c core.editor=true\`, \`-c core.editor=:\`, \`-c sequence.editor=true\` or
\`-c sequence.editor=:\` is the usual way to skip an editor, as in
\`git -c core.editor=true rebase --continue\`. These settings add no effect of
their own, so the command takes the decision it has without the setting. They
do not guarantee that no editor runs: \`GIT_EDITOR\` takes precedence, and
\`sequence.editor\` covers only the rebase todo list. Recommended allows
\`rebase --continue\`, \`rebase -i\` still asks and \`reset --hard\` still asks.
It may follow \`--no-pager\` or \`-P\`. Output destinations keep their writable-scope
check after the setting; Shield versions that cannot read past the setting to
verify a destination ask.

Any other value, such as \`-c core.editor=vim\`, another key, an attached
\`-ccore.editor=true\`, \`--config-env\` or a second \`-c\` matches no form and asks
in every profile, because those settings can run programs or change what Git reads.

Generate with \`node scripts/build-git-allow-by-default.mjs ${editorRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-noop-editor.test.mjs\`.
`;

const repositoryPathReadme = `# Git permissions ${repositoryPathRevision}

Requires Shield \`>=0.58.0, <1.0.0\`.

Loose and Recommended allow \`git --git-dir=.git --work-tree=. log --oneline\`
when the working directory and both explicit paths resolve inside the project.
Either selector works alone. Both accept a separate value or an equals sign.
An initial \`-C\` changes the base for relative paths. Strict reviews explicit
repository selection.

Outside or protected paths, Git directory pointers, repeated selectors, file
output, external diff and text conversion options require review. The path
check covers the submitted selectors. Git still loads the selected repository's
configuration and object storage as usual.

Other commands follow [${editorRevision}](../${editorRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${repositoryPathRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-repository-paths.test.mjs\`.
`;

const treeRepositoryPathReadme = `# Git permissions ${treeRepositoryPathRevision}

Requires Shield \`>=0.58.0, <1.0.0\`.

Loose and Recommended allow \`git ls-tree\` with explicit repository selectors
when the working directory and the supplied \`--git-dir\` and \`--work-tree\`
paths resolve inside the project. This includes listing tracked migration
filenames from a local remote-tracking ref in a Gate checkout:

\`\`\`sh
git --git-dir=.gate/repos/public/.git --work-tree=. ls-tree --name-only origin/staging supabase/migrations/
\`\`\`

Strict reviews explicit repository selection. Outside or protected paths,
repeated selectors and Git directory pointers require review in every profile.
The same checks apply to \`git log\` as in [${repositoryPathRevision}](../${repositoryPathRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${treeRepositoryPathRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-repository-paths.test.mjs\`.
`;

const gateRebaseReadme = `# Git permissions ${gateRebaseRevision}

Requires Shield \`>=0.58.0, <1.0.0\`.

From a Gate project root, Loose and Recommended publish a Codex prefix for
\`git -C .gate/repos/public rebase --onto\`. Shield requires the directory to
resolve inside the project and the command to supply a new base and any explicit
upstream and branch as positional revisions. Extra options and Strict require
review. Other Git commands follow [${treeRepositoryPathRevision}](../${treeRepositoryPathRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${gateRebaseRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-gate-rebase.test.mjs\`.
`;

const archiveOutputReadme = `# Git permissions ${archiveOutputRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

A leading \`--git-dir=DIR\` takes the decision of the same command without it,
in the same working folder, when \`DIR\` is an existing folder inside the
working folder whose repository data stays inside that folder. For example,
\`git --git-dir=meta/acme/.git --work-tree=. archive -o acme.tar HEAD\`
is decided as \`git archive -o acme.tar HEAD\`. \`--work-tree\` is
dropped only when it names the working folder itself, because Git resolves
paths from the work tree. Any other selector, such as a Git file pointing
elsewhere, a link or \`commondir\` leading out of the folder, a missing folder,
Shield state, a repeated selector or a selector before \`-C\`, keeps the
command as written. After a leading \`-C DIR\`, the selectors stay as written
and resolve from \`DIR\`. Explicit \`git log\` and \`git ls-tree\` repository-path rules from
${repositoryPathRevision} and ${treeRepositoryPathRevision} keep their decisions.

Loose and Recommended allow \`git archive -o FILE\` and \`--output=FILE\` when
\`FILE\` is in an approved writable location outside \`.git\`, \`.gate\` and
Shield state. Native Claude Code and Codex hooks include the system temporary
folders, so \`git archive --format=tar.gz -o /tmp/acme.tar.gz HEAD\` is allowed
there. Strict asks. A destination outside those locations, \`--add-file\`,
\`--remote\`, \`--exec\` or a form the path check cannot parse asks in every
profile. Archives written to standard output keep their earlier decision.
\`git -C DIR archive -o FILE\` resolves a relative \`FILE\` from \`DIR\`.

The earlier \`scoped-output-archive\` fixture asked for an archive written into
the project. It is now routine output, like \`git log --output\`. Earlier
repository-path fixtures that select the working folder's own repository, such
as \`git --git-dir=.git log --output=review.log\`, \`git --work-tree=. status\`
and \`git --git-dir=.git --work-tree=. reset --hard\`, now take the plain
command's decision, including Strict's Deny for \`reset --hard\`.

Other commands follow [${gateRebaseRevision}](../${gateRebaseRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${archiveOutputRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-archive-output.test.mjs\`.
`;

export async function gitNoIndexStatPack() {
  const pack = await gitVersionControlPack();
  pack.version = noIndexStatRevision;
  const outsideRead = pack.rules.find(rule => rule.id === 'outside-repository-read');
  outsideRead.conditions.arguments.prefix = [one(['grep', 'blame', 'annotate'])];
  pack.rules.push(tokens('diff-contents', ['diff'], [{prefix: '--contents'}], always,
    outsideRead.reason));
  const grammar = {
    kind: 'options', prefix: ['diff'],
    leading: {flags: ['--no-pager', '-P'], values: []},
    flags: ['--no-index', '--stat', '--no-ext-diff', '--no-textconv'],
    values: [],
    require_all: ['--no-index', '--stat', '--no-ext-diff', '--no-textconv'],
    operands: {match: {regex: '[^-\\x00\\r\\n][^\\x00\\r\\n]*'}, min: 2, max: 2},
  };
  const argumentPaths = {grammar, operands: {kind: 'file', path: {
    within: {root: 'read'},
    exclude: ['.git', '.gate', '.shield', '.config/shield', '.codex', '.claude', '.aws', '.ssh', '.env']
      .map(path => ({root: 'read', path})),
  }}};
  const forms = pack.invocations.git.segments.reduce(
    (prefixes, segment) => prefixes.flatMap(prefix => segment.map(part => [...prefix, ...part])), [[]]);
  pack.preconditions.push(...forms.map((prefix, index) => ({
    id: `no-index-stat-files-${index}`,
    conditions: {...git, arguments: {kind: 'risk_tokens', prefix: [...prefix, 'diff'], any_of: ['--no-index']}},
    requires_any: [{argument_paths: argumentPaths}],
    on_unmet: {decision: 'ask',
      message: 'Use --stat --no-ext-diff --no-textconv and two approved files for a no-index comparison.'},
  })));
  return pack;
}

// 0.13.2: `git --git-dir=DIR --work-tree=TREE diff` inspects the same changes
// as a plain `git diff`, but when the selector stays as written (a Git file, a
// selector after `-C`, a work tree other than the working folder) no rule
// matched it and the baseline fallback refused it. It now takes the same
// in-project repository-path check as `log` and `ls-tree`. Options that run
// configured programs, write a file or read outside the repository are
// forbidden, because the risk-token reviews do not see past the selectors.
export const diffRepositoryPathOptions = ['--ext-diff', '--textconv', '--output', '--no-index', '--contents'];
export async function gitDiffRepositoryPathPack() {
  const pack = await gitNoIndexStatPack();
  pack.version = diffRepositoryPathRevision;
  pack.rules.push(...repositoryPathRules('diff',
    'Inspect changes with explicit repository paths inside the project.', {
      flags: ['--ext-diff', '--textconv', '--no-index'], values: ['--output', '--contents'],
      forbid: diffRepositoryPathOptions,
    }));
  return pack;
}

export function gitDiffRepositoryPathFixtureCases() {
  return [...gitVersionControlFixtureCases(), ...gitDiffRepositoryPathCases()];
}

// 0.13.3: in a Gate checkout, rebase recovery restores a stash with
// `git --git-dir=.gate/repos/public/.git --work-tree=. stash apply OID`. Shield
// allows it, but Codex keeps `.git` folders read-only in its sandbox and asks
// again (issue #58). Like `gate-public-rebase-onto`, a rule exports the literal
// managed-checkout form as a Codex prefix. Because the prefix covers every
// command that starts with it, the rule asks for anything beyond the reviewed
// form: one stash reference and the flags `form-66-stash-apply` lists, from the
// project root, with both selectors inside the project. A Git directory that
// is a Git file, which can point to another repository, also asks.
export const gatePublicSelectors = ['--git-dir=.gate/repos/public/.git', '--work-tree=.'];
export const stashReference = '(?:stash@\\{[0-9]+\\}|[0-9a-f]{7,64})';
export async function gitGateStashPack() {
  const pack = await gitDiffRepositoryPathPack();
  pack.version = gateStashRevision;
  const apply = pack.rules.find(entry => entry.id === 'form-66-stash-apply');
  const prefix = [...gatePublicSelectors, 'stash', 'apply'];
  const projectRoot = {root: 'project'};
  const path = {within: projectRoot,
    exclude: ['.shield', '.config/shield', '.codex', '.claude', '.aws', '.ssh', '.env']
      .map(name => ({root: 'project', path: name}))};
  const selectors = {kind: 'options', prefix: ['stash', 'apply'],
    leading: {flags: [], values: ['--git-dir', '--work-tree']},
    flags: [...apply.conditions.arguments.flags], values: [], operands: true};
  pack.rules.push({
    id: 'gate-public-stash-apply', decision: everyday,
    reason: 'Restore a stash in the public repository of a Gate checkout.',
    conditions: {...git, arguments: {kind: 'prefix', values: prefix}},
    requirements: {
      cwd: {exact: projectRoot},
      arguments: {kind: 'options', prefix, flags: [...apply.conditions.arguments.flags], values: [],
        operands: {match: {regex: stashReference}, min: 0, max: 1}},
      argument_paths: {grammar: selectors, options: {'--git-dir': {path}, '--work-tree': {path}}},
    },
    on_unmet: {decision: 'ask',
      message: 'From the project root, restore one stash (stash@{N} or an object ID) with only --index or --quiet, or ask for approval.'},
    agents: {codex: {prefixes: [['git', ...prefix]]}},
  }, {
    id: 'gate-public-stash-apply-gitfile', decision: always,
    reason: 'Review a Git directory selector that names a file, which can point to another repository.',
    conditions: {...git, arguments: {kind: 'prefix', values: prefix},
      argument_paths: {grammar: {...selectors, require_all: ['--git-dir']},
        options: {'--git-dir': {path, kind: 'file'}}}},
  });
  return pack;
}

export function gitGateStashFixtureCases() {
  return [...gitDiffRepositoryPathFixtureCases(), ...gitGateStashCases()];
}

// 0.13.4: `git update-ref -d refs/remotes/origin/feature-x OID` asked with "May
// discard uncommitted work" (issue #61). Deleting, replacing or expiring refs
// never touches the index or the work tree; what is at stake is history that
// only the deleted ref or reflog entry kept reachable. The three rules now say so.
//
// Deleting a stale remote-tracking ref is what `git fetch --prune` does, which
// is everyday work outside Strict. The exact form `update-ref --no-deref -d
// refs/remotes/REMOTE/BRANCH OLD-OID` takes that decision: the old value makes
// Git refuse if the ref moved, and `--no-deref` keeps a symbolic ref under
// refs/remotes/ from deleting the local branch it points to. Without either,
// or for any other ref, deletion keeps its review and Strict's refusal.
export const refHistoryReasons = {
  'delete-ref': 'Delete a ref; commits only it kept reachable can be pruned later. The index and work tree are not affected.',
  'replace-ref-destruction': 'Delete or overwrite a replacement ref, which changes the history Git shows for an object. The index and work tree are not affected.',
  'reflog-destruction': 'Delete or expire reflog entries, which removes the record used to recover earlier ref positions. The index and work tree are not affected.',
};
// Each component starts without a dot, so no `..` component can leave refs/remotes/.
const refComponent = '[A-Za-z0-9_-][A-Za-z0-9._-]*';
export const remoteTrackingRef = `refs/remotes/${refComponent}/(?:${refComponent}/)*${refComponent}`;
export const fullObjectId = '[0-9a-f]{40}|[0-9a-f]{64}';
// One entry per flag order: a sequence cannot require two distinct flags in
// either order, and the ref must precede its old value.
const remoteRefDeletionOrders = [['', ['--no-deref', '-d']], ['-flags-reversed', ['-d', '--no-deref']]];
const remoteRefDeletion = flags => ['update-ref', ...flags, {regex: remoteTrackingRef}, {regex: fullObjectId}];
export async function gitRemoteRefDeletionPack() {
  const pack = await gitGateStashPack();
  pack.version = remoteRefDeletionRevision;
  for (const id of ['replace-ref-destruction', 'reflog-destruction'])
    pack.rules.find(entry => entry.id === id).reason = refHistoryReasons[id];
  // A review rule always outranks a checked allowance, so the `update-ref -d`
  // review moves to preconditions, as archive output did in 0.12.5: anything
  // but the exact remote-tracking form keeps the review and Strict's refusal.
  // Preconditions do not follow shared invocation routing, so the gate repeats
  // for every leading form the invocation group declares.
  const deleteRef = pack.rules.find(entry => entry.id === 'delete-ref');
  pack.rules = pack.rules.filter(entry => entry !== deleteRef);
  const forms = pack.invocations.git.segments.reduce(
    (prefixes, segment) => prefixes.flatMap(prefix => segment.map(part => [...prefix, ...part])), [[]]);
  pack.preconditions.push(...forms.map((prefix, index) => ({
    id: `ref-deletion-${index}`,
    conditions: {...git, arguments: {kind: 'risk_tokens', prefix: [...prefix, 'update-ref'],
      any_of: deleteRef.conditions.arguments.any_of}},
    requires_any: remoteRefDeletionOrders.map(([, flags]) =>
      ({arguments: {kind: 'sequence', prefix: [...prefix, ...remoteRefDeletion(flags)], rest: {kind: 'none'}}})),
    on_unmet: {decision: {...deleteRef.decision}, message: refHistoryReasons['delete-ref']},
  })));
  pack.rules.push(...remoteRefDeletionOrders.map(([suffix, flags]) => ({
    id: `delete-remote-tracking-ref${suffix}`, decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
    reason: 'Delete a remote-tracking ref only if it still points to the given object, as fetch --prune does; a fetch restores it while the remote branch exists.',
    conditions: {...git, arguments: {kind: 'sequence', prefix: remoteRefDeletion(flags), rest: {kind: 'none'}}},
    invocation: 'git',
  })));
  return pack;
}

export function gitRemoteRefDeletionFixtureCases() {
  return [...gitGateStashFixtureCases(), ...gitRemoteRefDeletionCases()];
}

// 0.13.5: Shield allows `git merge-tree` outside Strict, but no rule exported a
// Codex prefix for it. Since Git 2.38 the command writes the merged tree to the
// object store by default, which Codex's sandbox keeps read-only, so Codex asked
// for approval itself after Shield had allowed the command. A dedicated rule
// with the reviewed grammar and decision now exports ['git', 'merge-tree'].
// The reviewed rule itself can't: its invocation group adds leading options,
// and a Codex prefix needs a literal executable and argument prefix.
//
// The command's general allowance accepts every other `merge-tree` form, so the
// prefix covers those too. No merge-tree option runs a program; merge drivers
// configured for the repository can, as for any merge. Shield still decides each
// command, and Strict's Ask keeps the prefix out of `.codex/rules/shield.rules`.
export const reviewedMergeTreeRule = 'form-73-merge-tree';
export const mergeTreeRule = 'merge-tree-codex-prefix';
export const mergeTreePrefix = ['git', 'merge-tree'];
export async function gitMergeTreePrefixPack() {
  const pack = await gitRemoteRefDeletionPack();
  pack.version = mergeTreePrefixRevision;
  const reviewed = pack.rules.find(entry => entry.id === reviewedMergeTreeRule);
  const {conditions, decision} = structuredClone(reviewed);
  if (conditions.executable !== 'git' || conditions.arguments.prefix.join(' ') !== 'merge-tree')
    throw Error(`${reviewedMergeTreeRule} changed`);
  pack.rules.push({id: mergeTreeRule, conditions, decision,
    reason: 'Compute a merge result without changing refs, the index or the working tree, and let Codex run it outside its sandbox, since it may add objects to the object store. Strict reviews it.',
    agents: {codex: {prefixes: [mergeTreePrefix]}}});
  return pack;
}

export function gitMergeTreePrefixFixtureCases() {
  return [...gitRemoteRefDeletionFixtureCases(), ...gitMergeTreePrefixCases()];
}

const builds = {
  [revision[1]]: {pack: gitAllowByDefaultPack, cases: gitAllowByDefaultCases, previous: revision[0], readme},
  [outputRevision]: {pack: gitScopedOutputPack, cases: gitOutputCases, previous: revision[1], readme: outputReadme},
  [editorRevision]: {pack: gitNoopEditorPack, cases: gitNoopEditorCases, previous: outputRevision, readme: editorReadme},
  [repositoryPathRevision]: {pack: gitRepositoryPathPack, cases: gitRepositoryPathFixtureCases,
    previous: editorRevision, readme: repositoryPathReadme},
  [treeRepositoryPathRevision]: {pack: gitTreeRepositoryPathPack, cases: gitTreeRepositoryPathFixtureCases,
    previous: repositoryPathRevision, readme: treeRepositoryPathReadme},
  [gateRebaseRevision]: {pack: gitGateRebasePack, cases: gitGateRebaseFixtureCases,
    previous: treeRepositoryPathRevision, readme: gateRebaseReadme},
  [archiveOutputRevision]: {pack: gitArchiveOutputPack, cases: gitArchiveOutputFixtureCases,
    previous: gateRebaseRevision, readme: archiveOutputReadme},
  [versionControlRevision]: {pack: gitVersionControlPack, cases: gitVersionControlFixtureCases,
    previous: archiveOutputRevision, readme: versionControlReadme},
  [noIndexStatRevision]: {pack: gitNoIndexStatPack, cases: gitVersionControlFixtureCases,
    previous: versionControlRevision, readme: `# Git permissions ${noIndexStatRevision}

Loose and Recommended allow \`git diff --no-index --stat --no-ext-diff --no-textconv A B\`
when both operands resolve to approved files. Other no-index forms still ask.

Generate with \`node scripts/build-git-allow-by-default.mjs ${noIndexStatRevision}\`.
`},
  [diffRepositoryPathRevision]: {pack: gitDiffRepositoryPathPack, cases: gitDiffRepositoryPathFixtureCases,
    previous: noIndexStatRevision, split: true, readme: `# Git permissions ${diffRepositoryPathRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

Loose and Recommended allow \`git diff\` with explicit repository selectors
when the working directory and the supplied \`--git-dir\` and \`--work-tree\`
paths resolve inside the project, as \`git log\` and \`git ls-tree\` already do:

\`\`\`sh
git --git-dir=meta/acme/.git --work-tree=. diff --no-ext-diff --no-textconv --check
git -C scripts --git-dir=../.git --work-tree=.. diff --stat
\`\`\`

Strict reviews explicit repository selection. In every profile, a \`--git-dir\`
that names a Git file asks, because the file can point to another repository.
Outside or protected paths, repeated selectors, \`--ext-diff\`, \`--textconv\`,
\`--output\`, \`--no-index\`, \`--contents\` and their abbreviations, and
leading options other than \`--no-pager\` and \`-P\` also ask. Before this
release such a request matched no Git rule and the baseline fallback refused it.

Other commands follow [${noIndexStatRevision}](../${noIndexStatRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${diffRepositoryPathRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-diff-repository-paths.test.mjs\`.
`},
  [gateStashRevision]: {pack: gitGateStashPack, cases: gitGateStashFixtureCases,
    previous: diffRepositoryPathRevision, split: true, readme: `# Git permissions ${gateStashRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

From a Gate project root, Loose and Recommended publish a Codex prefix for

\`\`\`sh
git --git-dir=.gate/repos/public/.git --work-tree=. stash apply
\`\`\`

so restoring a stash during rebase recovery runs without a second Codex prompt
for writing the repository. Shield still checks the full command: the working
directory must be the project root, both selectors must resolve inside the
project, and the command may add only \`--index\`, \`--quiet\` or \`-q\` and at
most one stash reference (\`stash@{N}\` or an object ID). Anything else under the
prefix, or a Git directory that is a Git file, asks in every profile; Codex
then refuses it rather than run it outside its sandbox. Strict asks and
exports no prefix.

Another Git directory or work tree, \`stash pop\`, \`drop\` and other stash
commands keep their existing decisions and get no prefix.

Other commands follow [${diffRepositoryPathRevision}](../${diffRepositoryPathRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${gateStashRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-gate-stash.test.mjs\`.
`},
  [remoteRefDeletionRevision]: {pack: gitRemoteRefDeletionPack, cases: gitRemoteRefDeletionFixtureCases,
    previous: gateStashRevision, split: true, readme: `# Git permissions ${remoteRefDeletionRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

Loose and Recommended allow deleting a stale remote-tracking ref with a
precondition, the cleanup \`git fetch --prune\` performs after a merged pull
request's branch is deleted:

\`\`\`sh
git update-ref --no-deref -d refs/remotes/origin/feature-x 4f3c2b1a9e8d7c6b5a4f3c2b1a9e8d7c6b5a4f3c
\`\`\`

Git refuses if the ref no longer points to the full object ID given, and
\`--no-deref\` deletes the ref itself even if it is a symbolic ref pointing
elsewhere. \`-d\` and \`--no-deref\` may come in either order. Strict asks.

Any other ref deletion keeps its review, and Strict refuses it: a local branch
or tag, a remote-tracking ref without \`--no-deref\` or a full old object ID, or
extra options. Its reason now says what is at stake, commits that only the ref
kept reachable, instead of "May discard uncommitted work". \`git replace\`
deletions and reflog expiry get the same correction.

Other commands follow [${gateStashRevision}](../${gateStashRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${remoteRefDeletionRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-remote-ref-deletion.test.mjs\`.
`},
  [mergeTreePrefixRevision]: {pack: gitMergeTreePrefixPack, cases: gitMergeTreePrefixFixtureCases,
    previous: remoteRefDeletionRevision, split: true, readme: `# Git permissions ${mergeTreePrefixRevision}

Requires Shield \`>=0.66.1, <1.0.0\`.

Loose and Recommended export the Codex prefix \`git merge-tree\`, so Codex runs
an allowed merge preview such as

\`\`\`sh
git merge-tree --write-tree --name-only HEAD origin/main
\`\`\`

without asking for approval itself. Since Git 2.38 the command writes the
merged tree to the object store by default, which Codex's sandbox keeps
read-only. Shield's decisions don't change: \`git merge-tree\` never changes
refs, the index or the work tree, so it is allowed outside Strict.

The prefix covers every \`git merge-tree\` command Shield allows. No
\`merge-tree\` option runs a program, but merge drivers configured for the
repository can, as for any merge, and they now run outside the Codex sandbox.
Strict asks and exports no prefix. Leading options such as \`git --no-pager\`
or \`git -C DIR\` aren't covered by the prefix.

Other commands follow [${remoteRefDeletionRevision}](../${remoteRefDeletionRevision}/README.md).

Generate with \`node scripts/build-git-allow-by-default.mjs ${mergeTreePrefixRevision}\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/git-merge-tree-prefix.test.mjs\`.
`},
};

export async function buildGitAllowByDefault(version = revision[1]) {
  const build = builds[version];
  if (!build) throw Error(`Unknown Git pack version ${version}`);
  const directory = new URL(`../packs/canonic/git/${version}/`, import.meta.url);
  const previous = new URL(`../packs/canonic/git/${build.previous}/`, import.meta.url);
  const pack = await build.pack();
  const cases = await build.cases();
  await mkdir(directory, {recursive: true});
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack, null, 2) + '\n');
  // Releases from 0.13.2 split fixtures at Shield's 1024-case document limit;
  // earlier releases keep their single published cases.json.
  const fixtures = build.split ? splitCaseFiles({schema_version: 1, cases}) : [['cases.json', {schema_version: 1, cases}]];
  for (const [file, document] of fixtures)
    await writeFile(new URL(file, directory), JSON.stringify(document, null, 2) + '\n');
  await copyFile(new URL('commands.json', previous), new URL('commands.json', directory));
  await copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', directory));
  await writeFile(new URL('README.md', directory), build.readme);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await buildGitAllowByDefault(process.argv[2] ?? revision[1]);
