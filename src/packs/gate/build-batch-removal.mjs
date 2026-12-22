// Cover what Gate 0.44.0 added: the `cherry_pick` MCP tool, the `paths` list
// of `worktree_remove`, and forced deletion of branches on a remote. 0.3.0
// allowed `cherry_pick` only as an unlisted tool, without checking its
// `config`, asked about every `paths` removal because it required `path`, and
// allowed a forced remote deletion as if it only lost local branches.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {batchRemovalCases} from './batch-removal-cases.mjs';

export const previous = packDirectory('gate', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('gate', version);

export const capability = 'field-path-arrays-v1';
export const remoteForceReason = 'Delete branches on a shared remote even when their commits exist nowhere else.';
export const newRules = ['mcp-cherry_pick', 'mcp-worktree_remove-paths', 'mcp-worktree_remove-paths-project',
  'mcp-branch_remove-remote-force', 'branch-remove-remote-force', 'branch-delete-remote-force'];
export const newCommands = ['branch-remove-remote-force', 'branch-delete-remote-force'];
export const newPreconditions = ['mcp-worktree_remove_preview-paths-destination',
  'mcp-worktree_remove_preview-paths-destination-explicit-project'];

// `paths` is checked in the preview now, so this malformed value asks, as a
// malformed `path` already did. batchRemovalCases decides it again.
export const replacedCases = ['current-mcp-one-preview-worktree_remove_preview-malformed-recommended'];

const present = {not: {exact: null}};

const find = (entries, id) => {
  const entry = entries.find(candidate => candidate.id === id);
  if (!entry) throw Error(`gate ${previous} has no ${id}`);
  return entry;
};

/** Field paths with the check on `/path` applied to every item of `/paths`. */
function listPaths({'/path': single, ...others}) {
  return {...others, '/paths': {...single, each: ''}};
}

export async function batchRemovalPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities.push(capability);
  const {rules, preconditions} = pack;

  // Continue or abort a stopped cherry-pick, like `rebase`.
  const {permissions} = pack.mcp_integrations.gate;
  permissions.cherry_pick = 'allow';
  pack.mcp_integrations.gate.permissions = Object.fromEntries(Object.entries(permissions).sort(([a], [b]) => a < b ? -1 : 1));
  find(rules, 'mcp-unlisted').conditions.tool.not.one_of.push('cherry_pick');
  find(preconditions, 'gate-mcp-config-path').conditions.tool.one_of.push('cherry_pick');
  rules.push({
    id: 'mcp-cherry_pick', decision: 'allow',
    conditions: {domain: 'mcp', server: 'gate', tool: 'cherry_pick'},
    reason: 'Continue or abandon a cherry-pick stopped on conflicts in the checked-out branch.',
  });

  // `path` and `paths` exclude each other, and each has its own rule.
  for (const [id, listId] of [['mcp-worktree_remove', 'mcp-worktree_remove-paths'],
    ['mcp-worktree_remove-project', 'mcp-worktree_remove-paths-project']]) {
    const rule = find(rules, id);
    const list = structuredClone(rule);
    list.id = listId;
    list.conditions.fields = {...list.conditions.fields, '/paths': present};
    list.requirements.field_paths = listPaths(list.requirements.field_paths);
    rule.conditions.fields = {...rule.conditions.fields, '/path': present};
    rules.push(list);
  }
  for (const id of ['mcp-worktree_remove-destination', 'mcp-worktree_remove-destination-explicit-project']) {
    const {requires_any: branches} = find(preconditions, id);
    branches.push({field_paths: listPaths(structuredClone(branches[0].field_paths))});
  }
  for (const [id, listId] of [['mcp-worktree_remove_preview-destination', newPreconditions[0]],
    ['mcp-worktree_remove_preview-destination-explicit-project', newPreconditions[1]]]) {
    const list = structuredClone(find(preconditions, id));
    list.id = listId;
    const {'/path': _, ...fields} = list.conditions.fields;
    list.conditions.fields = {'/paths': present, ...fields};
    list.requires_any = list.requires_any.map(({field_paths}) => ({field_paths: listPaths(field_paths)}));
    preconditions.push(list);
  }

  // A forced deletion on a remote can lose commits other people rely on. The
  // preview changes nothing. Without force, Gate deletes only kept branches.
  rules.push({
    id: 'mcp-branch_remove-remote-force', decision: 'allow',
    conditions: {domain: 'mcp', server: 'gate', tool: 'branch_remove', fields: {'/force': {exact: true}, '/remote': present}},
    reason: remoteForceReason,
    requirements: {fields: {'/dry_run': {exact: true}}},
    on_unmet: {decision: 'ask', message: `${remoteForceReason} Omit force to delete only branches whose changes are kept elsewhere.`},
  });
  const forced = find(rules, 'branch-remove-force');
  // `gate branch -D` is Gate's Git spelling of `gate branch remove --force`.
  for (const [id, prefix, force] of [['branch-remove-remote-force', ['branch', 'remove'], ['--force', '-f']],
    ['branch-delete-remote-force', ['branch'], ['-D']]]) {
    const {domain, executable, arguments: grammar} = structuredClone(forced.conditions);
    rules.push({
      id, decision: 'ask', reason: remoteForceReason,
      conditions: {domain, executable, arguments: {...grammar, prefix,
        flags: [...new Set([...grammar.flags, ...force, '--dry-run'])],
        values: [...grammar.values, '--repo', '--confirm', '--remote'],
        require_all: ['--remote'], require_any: force, forbid: ['--dry-run']}},
    });
  }
  return pack;
}

/** The command index with the new CLI rules. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'gate').rule_ids.push(...newCommands);
  return `${JSON.stringify(index, null, 2)}\n`;
}

/** The retained fixtures without the replaced row, then the new cases. */
export async function caseFiles() {
  const seen = new Set();
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.filter(row => {
    if (!replacedCases.includes(row.name)) return true;
    seen.add(row.name);
    return false;
  })}));
  const missing = replacedCases.filter(name => !seen.has(name));
  if (missing.length) throw Error(`gate ${previous} has no fixture rows ${missing.join(', ')}`);
  return [...documents, batchRemovalCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/gate ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Gate 0.44.0, which added
the \`cherry_pick\` MCP tool, removal of several worktrees in one call, and
deletion of branches on a remote.

| Request | 0.3.0 | 0.3.1 |
| --- | --- | --- |
| \`cherry_pick\` MCP tool in the approved project | Allow, as an unlisted tool | Allow |
| \`cherry_pick\` with a \`config\` outside approved read folders | Allow | Deny, as for other tools |
| \`worktree_remove\` with \`paths\` inside approved write folders | Ask | Allow |
| \`worktree_remove\` with any of \`paths\` outside them or in a protected folder | Ask | Ask |
| \`worktree_remove_preview\` with any of \`paths\` outside approved read folders | Allow | Ask, as for \`path\` |
| \`branch_remove\` with \`remote\` and \`force\` | Allow | Ask |
| \`gate branch remove --remote NAME --force\`, or \`gate branch -D --remote NAME\` | Allow | Ask |

A forced deletion on a remote can delete commits that exist nowhere else, for
everyone who uses that remote. Its previews stay allowed: \`--dry-run\`,
\`dry_run\` and \`branch_remove_preview\`. Without \`force\`, Gate deletes only
branches whose changes are kept elsewhere, and that stays allowed, as does
forced deletion of local branches.

${executablePrefixGuide(['gate'])}

Everything else carries forward from [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-batch-removal.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await batchRemovalPack(), cases: await caseFiles(),
    commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
