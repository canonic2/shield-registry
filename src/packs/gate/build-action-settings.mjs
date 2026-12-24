// Gate 0.4.0: let settings decide whether leased force pushes, remote branch
// deletion and remote changes ask. Git 0.15.0 shares all three.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, asks, findEntry, protectedBranch, retainedCases, reviewWhen, versionControlSettings} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('gate', '0.3.1');
export const version = '0.4.0';
export const directory = packDirectory('gate', version);
export const settings = versionControlSettings;

const remoteRules = ['remote-rename-confirm', 'remote-remove-confirm', 'remote-rm-confirm',
  'mcp-remote_rename', 'mcp-remote_rename-project', 'mcp-remote_remove', 'mcp-remote_remove-project'];
const deletionRules = ['branch-remove-remote-force', 'branch-delete-remote-force', 'mcp-branch_remove-remote-force'];
export const changedRules = [...remoteRules, ...deletionRules];
export const changedGates = [];
export const addedRules = remoteRules.filter(id => id.startsWith('mcp-')).map(id => `${id}-allowed`);
const checkedBranches = 8;
export const addedGates = ['force-push-review', 'mcp-force-push-review', 'remote-branch-deletion-review',
  'remote-branch-delete-review', 'mcp-remote-branch-deletion-review', 'remote-branch-deletion-protected',
  'remote-branch-delete-protected', 'mcp-remote-branch-deletion-protected-branch',
  ...Array.from({length: checkedBranches}, (_, index) => `mcp-remote-branch-deletion-protected-${index}`),
  'mcp-remote-branch-deletion-overflow'];

const present = {not: {exact: null}};
const deletionMessage = 'Delete branches on a remote, which can delete commits that exist nowhere else.';
const protectedMessage = 'This deletes main or master on a remote: ask for approval.';

function gates(rules) {
  const {conditions: pushed} = findEntry(rules, 'push-force-with-lease');
  const grammar = extra => ({...structuredClone(pushed.arguments), ...extra});
  const gate = (id, conditions, requires, message, when) =>
    ({id, ...(when ? {when} : {}), conditions, requires_any: requires, on_unmet: {decision: 'ask', message}});
  const {domain, executable} = pushed;
  const preview = {fields: {'/dry_run': {exact: true}}};
  const mcp = (tool, fields) => ({domain: 'mcp', server: 'gate', tool, fields});

  const pushFlags = [...pushed.arguments.flags, '-u', '--set-upstream', '-n', '--dry-run'];
  // `gate branch -d` and `-D` are Gate's Git spellings of `gate branch remove`.
  const deletions = [['remote-branch-deletion', 'branch-remove-remote-force', ['--force', '-f'], []],
    ['remote-branch-delete', 'branch-delete-remote-force', ['-D'], ['-D', '-d']]];
  const cli = deletions.flatMap(([id, source, forced, any]) => {
    const base = structuredClone(findEntry(rules, source).conditions.arguments);
    base.flags = [...new Set([...base.flags, ...any])];
    delete base.forbid;
    delete base.require_any;
    const {require_all: _, ...open} = base;
    // Checking the operands needs every option to be known; others ask.
    const {unknown_options: _skip, ...strict} = open;
    return [
      gate(`${id}-review`, {domain, executable, arguments: {...base, ...(any.length ? {require_any: any} : {})}},
        [{arguments: {...open, require_any: ['--dry-run']}}], deletionMessage, asks('remote_branch_deletion')),
      gate(`${id}-protected`, {domain, executable, arguments: {...base, require_any: forced, forbid: ['--dry-run']}},
        [{arguments: {...strict, operands:{match: {not: {regex: protectedBranch}}}}}], protectedMessage),
    ];
  });
  const forced = {'/force': {exact: true}, '/remote': present};
  const byId = [
    gate('force-push-review', {domain, executable, arguments: grammar()},
      [{arguments: grammar({flags: pushFlags, require_any: ['-n', '--dry-run']})}],
      'Replace a remote branch with rewritten history.', asks('force_pushes')),
    gate('mcp-force-push-review', mcp('push', {'/force_with_lease': {text: {not: {exact: ''}}}}),
      [{fields: {'/force_with_lease': {exact: null}}}], 'Replace a remote branch with rewritten history.', asks('force_pushes')),
    ...cli,
    gate('mcp-remote-branch-deletion-review', mcp('branch_remove', {'/remote': present}), [preview], deletionMessage,
      asks('remote_branch_deletion')),
    gate('mcp-remote-branch-deletion-protected-branch', mcp('branch_remove', {...forced, '/branch': {text: {regex: protectedBranch}}}),
      [preview], protectedMessage),
    ...Array.from({length: checkedBranches}, (_, index) => gate(`mcp-remote-branch-deletion-protected-${index}`,
      mcp('branch_remove', {...forced, [`/branches/${index}`]: {text: {regex: protectedBranch}}}), [preview], protectedMessage)),
    gate('mcp-remote-branch-deletion-overflow', mcp('branch_remove', {...forced, [`/branches/${checkedBranches}`]: present}), [preview],
      `Only the first ${checkedBranches} branches are checked for main and master: delete fewer at once, or ask for approval.`),
  ];
  return addedGates.map(id => findEntry(byId, id));
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  pack.preconditions.push(...gates(pack.rules));
  // No other rule allows these MCP tools, so the default needs its own Allow.
  const allowed = addedRules.map(id => ({...structuredClone(findEntry(pack.rules, id.replace(/-allowed$/, ''))), id,
    decision: 'allow', when: allows('remote_changes'), reason: 'Rename or remove a remote in the approved project.'}));
  reviewWhen(pack.rules, 'remote_changes', remoteRules);
  reviewWhen(pack.rules, 'remote_branch_deletion', deletionRules);
  pack.rules.push(...allowed);
  return pack;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# canonic/gate ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Three new settings decide whether common Gate actions ask, from the CLI and
over MCP. Each is \`allow\` by default; choose \`ask\` to review every request.
Previews never ask.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`force_pushes\` | \`gate push --force-with-lease\` and \`push\` with \`force_with_lease\` | \`main\` and \`master\`, and pushes that don't name the remote and branch |
| \`remote_branch_deletion\` | \`gate branch remove --remote\`, \`gate branch -d\` or \`-D\` with \`--remote\`, and \`branch_remove\` with \`remote\` | Forced deletion of \`main\` or \`master\`, or of more than ${checkedBranches} branches in one MCP call |
| \`remote_changes\` | \`gate remote rename\`, \`remove\` and \`rm\`, and \`remote_rename\` and \`remote_remove\` | \`remote set-url\`, which changes where pushes go |

0.3.1 asked about remote changes and forced remote deletion. It allowed leased
pushes to a named branch and unforced remote deletion; now \`ask\` reviews those
too.

A forced deletion on a remote can delete commits that exist nowhere else.
Without \`--force\`, Gate deletes only branches whose changes are kept elsewhere.

canonic/git has the same settings.

${executablePrefixGuide(['gate'])}

Everything else carries forward from [0.3.1](../0.3.1/README.md).

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
