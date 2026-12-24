// Git 0.15.0: let settings decide whether force pushes, remote branch
// deletion, remote changes and hook bypass ask. Gate 0.4.0 shares the first
// three.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, asks, findEntry, protectedBranch, retainedCases, reviewWhen, versionControlSettings} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('git', '0.14.1');
export const version = '0.15.0';
export const directory = packDirectory('git', version);

export const settings = {
  ...versionControlSettings,
  hook_bypass: actionSetting('Let the agent skip Git hooks with --no-verify without asking?',
    'Whether commit, rebase, merge and push ask first when --no-verify skips the hooks of the repository.'),
};

// Tokens that make a push replace or delete remote refs, with Git's
// abbreviations of the long options.
const force = ['--force', {prefix: '--force='}, {regex: '-[A-Za-z0-9]*f[A-Za-z0-9]*'}, {prefix: '+'},
  {regex: '--for(?:c(?:e)?)?(?:=.*)?'}, {regex: '--force-[a-z-]*(?:=.*)?'}];
const deletion = ['--delete', {prefix: '--delete='}, {regex: '-[A-Za-z0-9]*d[A-Za-z0-9]*'}, {prefix: ':'},
  {regex: '--de(?:l(?:e(?:t(?:e)?)?)?)?(?:=.*)?'}];
const noVerify = ['--no-verify', {prefix: '--no-verify='}];
const skipsHooks = 'Skip the hooks of the repository.';

const hookRules = ['rewrite-or-hook-bypass', 'rebase-hook-bypass'];
export const changedRules = ['forced-or-deleting-push', ...hookRules];
export const changedGates = Array.from({length: 15}, (_, index) => `leased-push-branch-${index}`);
export const addedGates = [];

function reviews(leads) {
  const rule = (id, setting, args, reason) => ({id, when: asks(setting), decision: 'ask', invocation: 'git', reason,
    conditions: {domain: 'argv', executable: 'git', arguments: args}});
  const tokens = (prefix, any_of) => ({kind: 'risk_tokens', prefix, any_of});
  return [
    ...leads.flatMap((lead, index) => [
      rule(`force-push-review-${index}`, 'force_pushes', tokens([...lead, 'push'], force),
        'Replace a remote branch with rewritten history.'),
      rule(`remote-branch-deletion-review-${index}`, 'remote_branch_deletion', tokens([...lead, 'push'], deletion),
        'Delete a branch on a remote, which can delete commits that exist nowhere else.'),
    ]),
    ...['push', 'merge'].map(command => rule(`${command}-hook-bypass`, 'hook_bypass', tokens([command], noVerify), skipsHooks)),
    rule('remote-changes-review', 'remote_changes',
      {kind: 'prefix', values: ['remote', {one_of: ['rename', 'remove', 'rm', 'set-url']}]},
      'Rename or remove a remote, or change its URL.'),
  ];
}
export const addedRules = reviews(changedGates.map(() => [])).map(({id}) => id);

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.settings = {...pack.settings, ...settings};
  if (!pack.capabilities.includes('settings-v1')) pack.capabilities.push('settings-v1');

  // Mirroring and pruning touch refs the command does not name.
  const push = findEntry(pack.rules, 'forced-or-deleting-push');
  push.conditions.arguments.any_of = push.conditions.arguments.any_of.filter(token => /--(?:mi|pru)/.test(JSON.stringify(token)));
  push.reason = 'Mirror or prune a remote, which can delete branches the command does not name.';
  reviewWhen(pack.rules, 'hook_bypass', hookRules);
  for (const id of hookRules) findEntry(pack.rules, id).reason = skipsHooks;

  // Every push that replaces or deletes a remote ref must name the remote and
  // the branches, and none of them may be main or master.
  const leads = changedGates.map(id => {
    const gate = findEntry(pack.preconditions, id);
    const tokens = gate.conditions.arguments;
    tokens.any_of = [...force, ...deletion];
    const [{arguments: grammar}] = gate.requires_any;
    grammar.flags.push('--force', '-f', '--delete', '-d');
    grammar.forbid.push('--prune');
    grammar.operands.match.not.regex = `\\+?(?:[^:]*:)?(?:${protectedBranch}|HEAD|@)|\\+?:|[^*]*\\*.*`;
    gate.on_unmet.message = 'This push rewrites or deletes remote branches: name the remote and branches other than main or master, or ask for approval.';
    return tokens.prefix.slice(0, -1);
  });
  pack.rules.push(...reviews(leads));
  return pack;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# Git permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Four new settings decide whether common Git actions ask. Each is \`allow\` by
default; choose \`ask\` to review every request.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`force_pushes\` | \`git push --force\`, \`-f\`, \`--force-with-lease\` and \`+BRANCH\` | \`main\` and \`master\`, and pushes that don't name the remote and branch |
| \`remote_branch_deletion\` | \`git push --delete\`, \`-d\` and \`:BRANCH\` | \`main\` and \`master\`, \`--mirror\` and \`--prune\` |
| \`remote_changes\` | \`git remote rename\`, \`remove\`, \`rm\` and \`set-url\` | None |
| \`hook_bypass\` | \`--no-verify\` on \`commit\`, \`rebase\`, \`merge\` and \`push\`, and \`git commit -n\` | None |

0.14.1 asked about every \`--force\`, \`+BRANCH\` and deleting push, and about
\`--no-verify\` on \`commit\` and \`rebase\`. It allowed leased pushes to a named
branch, remote changes, and \`--no-verify\` on \`merge\` and \`push\`; now
\`ask\` reviews those too.

Deleting a remote branch, or replacing one without a lease, can delete commits
that exist nowhere else. A force push with a wildcard such as
\`+refs/heads/*:refs/heads/*\` always asks, because it can include \`main\`.

canonic/gate has the same \`force_pushes\`, \`remote_branch_deletion\` and
\`remote_changes\` settings.

Everything else carries forward from [0.14.1](../0.14.1/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
