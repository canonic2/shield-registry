// Gate 0.4.2 hardens Gate 0.4.1 against Gate 0.47.0:
// - Hidden `gate guard`, `gate mcp __worker`, and `gate mcp __publish-installation`
//   require review instead of falling through to `unlisted` (Allow).
// - `gate branch -d --force` / `-f` and `gate branch --delete` match the same
//   remote deletion and protected-branch rules as `gate branch -D`.
// - Leading `-C` checks write roots on every CLI write rule (including `rm --cached`),
//   and `setup`, `discard`, `merge`, `rebase`, `branch fast-forward`, `cherry-pick`,
//   and `branch -d/-D/--delete` have `*-write-folder` preconditions so a read-only
//   working directory cannot fall through to `unlisted`.
// - `gate setup --agent hub` and MCP `setup({agents: ["hub"]})` ask on `--scope user`
//   or `--remove`.
// - Mutating MCP tools (`merge`, `rebase`, `cherry_pick`, `branch_fast_forward`,
//   `setup`) check `/project` against write roots (preserving verified main checkout
//   for `rebase` and `merge` with `ff_only: true`).
// - Explicit `gate cherry-pick` CLI rules and `.env`/`.mcp.json` input-file exclusions.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {asks, findEntry, retainedCases} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {interfaceHardeningCases} from './interface-hardening-cases.mjs';

export const previous = packDirectory('gate', '0.4.1');
export const version = '0.4.2';
export const directory = packDirectory('gate', version);

const gateLeading = {flags: ['--json'], values: ['--project', '-C', '--config'], interleaved: true};
const writeExclude = [
  {root: 'project', path: '.git'},
  {root: 'project', path: '.shield'},
  {root: 'project', path: '.aws'},
  {root: 'project', path: '.ssh'},
  {root: 'project', path: '.codex'},
  {root: 'project', path: '.claude'},
];
const extraProtected = [{root: 'project', path: '.env'}, {root: 'project', path: '.mcp.json'}];
const inputFilePreconditions = [
  'add-input-file', 'commit-input-file', 'apply-input-file',
  'mcp-apply-input-file', 'mcp-apply_preview-input-file',
  'mcp-commit-input-file', 'mcp-commit_preview-input-file',
];
export const newCliRules = [
  'branch-delete-remote-force-long',
  'branch-delete-remote-force-short',
  'cherry-pick',
  'cherry-pick-help',
  'cherry-pick-help-short',
];
export const addedPreconditions = [
  'guard-review',
  'mcp-worker-review',
  'mcp-publish-installation-review',
  'remote-branch-delete-force-protected',
  'remote-branch-delete-short-force-protected',
  'branch-delete-write-folder',
  'setup-write-folder',
  'discard-write-folder',
  'merge-write-folder',
  'rebase-write-folder',
  'branch-fast-forward-write-folder',
  'cherry-pick-write-folder',
  'mcp-project-setup-user-scope',
  'mcp-project-setup-remove',
  'mcp-write-project-boundary',
];

function writeFolderGate(template, id, values, customCondition) {
  const gate = structuredClone(template);
  gate.id = id;
  gate.conditions.arguments = customCondition ?? {kind: 'prefix', leading: structuredClone(gateLeading), values};
  return gate;
}

function internalReviewGate(executable, id, prefix, message) {
  return {
    id,
    conditions: {
      domain: 'argv',
      executable: structuredClone(executable),
      arguments: {kind: 'prefix', leading: structuredClone(gateLeading), values: prefix},
    },
    requires_any: [{
      arguments: {
        kind: 'options',
        leading: structuredClone(gateLeading),
        prefix,
        flags: ['--help', '-h', '--json'],
        values: ['--project', '-C', '--config'],
        operands: true,
        unknown_options: 'skip',
        require_any: ['--help', '-h'],
      },
    }],
    on_unmet: {decision: 'ask', message},
  };
}

function addProtectedFiles(pathSpec) {
  if (!pathSpec?.exclude) return;
  for (const entry of extraProtected) {
    if (!pathSpec.exclude.some(item => item.root === entry.root && item.path === entry.path)) {
      pathSpec.exclude.push(structuredClone(entry));
    }
  }
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  const executable = structuredClone(findEntry(pack.rules, 'version').conditions.executable);
  const addWriteTemplate = findEntry(pack.preconditions, 'add-write-folder');

  // 1. Copy `--project` write check to `-C` on every CLI write rule missing `-C`.
  for (const rule of pack.rules) {
    const opts = rule.requirements?.argument_paths?.options;
    if (opts?.['--project']?.path?.within?.root === 'write' && !opts['-C']) {
      opts['-C'] = structuredClone(opts['--project']);
      const grammar = rule.requirements.argument_paths.grammar;
      if (grammar.values && !grammar.values.includes('-C')) grammar.values.push('-C');
      if (grammar.leading?.values && !grammar.leading.values.includes('-C')) grammar.leading.values.push('-C');
    }
  }

  // `rm-cached` lacked `--project`/`-C` path checks entirely.
  const rmCached = findEntry(pack.rules, 'rm-cached');
  const writeProject = {path: {within: {root: 'write'}, exclude: structuredClone(writeExclude)}};
  rmCached.requirements.argument_paths = {
    grammar: {
      kind: 'options',
      prefix: ['rm'],
      leading: structuredClone(gateLeading),
      flags: ['--json', '--cached'],
      values: ['--project', '-C', '--config', '-r', '--repo'],
      operands: true,
      unknown_options: 'skip',
    },
    options: {'--project': structuredClone(writeProject), '-C': structuredClone(writeProject)},
  };

  // 2. Cover `--delete` and `-d`/`--delete` + `-f`/`--force` for remote branch deletion.
  const deleteReview = findEntry(pack.preconditions, 'remote-branch-delete-review');
  if (!deleteReview.conditions.arguments.flags.includes('--delete')) deleteReview.conditions.arguments.flags.push('--delete');
  if (!deleteReview.conditions.arguments.require_any.includes('--delete')) deleteReview.conditions.arguments.require_any.push('--delete');
  if (!deleteReview.requires_any[0].arguments.flags.includes('--delete')) deleteReview.requires_any[0].arguments.flags.push('--delete');

  const deleteProtected = findEntry(pack.preconditions, 'remote-branch-delete-protected');
  if (!deleteProtected.conditions.arguments.flags.includes('--delete')) deleteProtected.conditions.arguments.flags.push('--delete');
  if (!deleteProtected.requires_any[0].arguments.flags.includes('--delete')) deleteProtected.requires_any[0].arguments.flags.push('--delete');

  const makeDeleteForceProtected = (id, forceFlag) => {
    const gate = structuredClone(deleteProtected);
    gate.id = id;
    gate.conditions.arguments.require_all = ['--remote', forceFlag];
    gate.conditions.arguments.require_any = ['-d', '--delete'];
    return gate;
  };

  const branchDeleteForceRule = findEntry(pack.rules, 'branch-delete-remote-force');
  if (!branchDeleteForceRule.conditions.arguments.flags.includes('--delete')) {
    branchDeleteForceRule.conditions.arguments.flags.push('--delete');
  }
  const makeDeleteForceRule = (id, forceFlag) => {
    const rule = structuredClone(branchDeleteForceRule);
    rule.id = id;
    rule.conditions.arguments.flags = [...new Set([...rule.conditions.arguments.flags, '-d', '--delete'])];
    rule.conditions.arguments.require_all = ['--remote', forceFlag];
    rule.conditions.arguments.require_any = ['-d', '--delete'];
    return rule;
  };

  // 3. Harden `setup-agent-approvals`: apply regardless of cwd, and require
  //    `--scope project` (if specified) and no `--remove` on `--agent hub`/`box`.
  const setupAgents = findEntry(pack.preconditions, 'setup-agent-approvals');
  delete setupAgents.conditions.cwd;
  const hubBranch = setupAgents.requires_any[1].arguments;
  hubBranch.values = hubBranch.values.map(entry => entry === '--scope' ? {name: '--scope', match: 'project'} : entry);
  hubBranch.forbid = ['--remove'];

  // 4. Add `.env` and `.mcp.json` exclusions to all input-file preconditions.
  for (const id of inputFilePreconditions) {
    const gate = findEntry(pack.preconditions, id);
    for (const req of gate.requires_any) {
      if (req.argument_paths?.options) {
        for (const spec of Object.values(req.argument_paths.options)) addProtectedFiles(spec.path);
      }
      if (req.argument_paths?.operands?.path) addProtectedFiles(req.argument_paths.operands.path);
      if (req.field_paths) {
        for (const spec of Object.values(req.field_paths)) addProtectedFiles(spec.path);
      }
    }
  }

  // 5. Explicit `gate cherry-pick` CLI rules (`--continue`, `--abort`, `--help`, `-h`).
  const cherryPickRules = [
    {
      id: 'cherry-pick',
      conditions: {
        domain: 'argv',
        executable: structuredClone(executable),
        arguments: {
          kind: 'options',
          leading: structuredClone(gateLeading),
          prefix: ['cherry-pick'],
          flags: ['--json', '--continue', '--abort'],
          values: ['--project', '-C', '--config', '-r', '--repo'],
          operands: true,
          unknown_options: 'skip',
        },
        cwd: {within: {root: 'write'}},
      },
      decision: 'allow',
      reason: 'Continue or abandon a cherry-pick stopped on conflicts in the checked-out branch.',
      requirements: {
        argument_paths: {
          grammar: {
            kind: 'options',
            leading: structuredClone(gateLeading),
            prefix: ['cherry-pick'],
            flags: ['--json', '--continue', '--abort'],
            values: ['--project', '-C', '--config', '-r', '--repo'],
            operands: true,
            unknown_options: 'skip',
          },
          options: {'--project': structuredClone(writeProject), '-C': structuredClone(writeProject)},
        },
      },
      on_unmet: {decision: 'ask', message: 'Choose paths inside the approved roots and supported command syntax.'},
    },
    {
      id: 'cherry-pick-help',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'exact', values: ['cherry-pick', '--help']}},
      decision: 'allow',
      reason: 'Print built-in help for a command.',
    },
    {
      id: 'cherry-pick-help-short',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'exact', values: ['cherry-pick', '-h']}},
      decision: 'allow',
      reason: 'Print built-in help for a command.',
    },
  ];

  pack.rules.push(
    makeDeleteForceRule('branch-delete-remote-force-long', '--force'),
    makeDeleteForceRule('branch-delete-remote-force-short', '-f'),
    ...cherryPickRules,
  );

  // 6. Add new preconditions for hidden internal commands, forced branch delete,
  //    missing write-folder boundaries, MCP setup user-scope/remove, and
  //    mutating MCP `/project` write boundary.
  pack.preconditions.push(
    internalReviewGate(executable, 'guard-review', ['guard'], 'Review internal Gate Git hook execution.'),
    internalReviewGate(executable, 'mcp-worker-review', ['mcp', '__worker'], 'Review internal Gate MCP worker processes.'),
    internalReviewGate(executable, 'mcp-publish-installation-review', ['mcp', '__publish-installation'], 'Review updating user-level Gate MCP installation metadata.'),
    makeDeleteForceProtected('remote-branch-delete-force-protected', '--force'),
    makeDeleteForceProtected('remote-branch-delete-short-force-protected', '-f'),
    writeFolderGate(addWriteTemplate, 'branch-delete-write-folder', null, {
      kind: 'options',
      leading: structuredClone(gateLeading),
      prefix: ['branch'],
      flags: ['--json', '-A', '-f', '-S', '--force', '-D', '-d', '--delete', '--dry-run', '--help', '-h'],
      values: ['--project', '-r', '-m', '-c', '-C', '-b', '--config', '--repo', '--confirm', '--remote'],
      operands: true,
      unknown_options: 'skip',
      require_any: ['-d', '-D', '--delete'],
      forbid: ['--dry-run', '--help', '-h'],
    }),
    writeFolderGate(addWriteTemplate, 'setup-write-folder', ['setup']),
    writeFolderGate(addWriteTemplate, 'discard-write-folder', ['discard']),
    writeFolderGate(addWriteTemplate, 'merge-write-folder', ['merge']),
    writeFolderGate(addWriteTemplate, 'rebase-write-folder', ['rebase']),
    writeFolderGate(addWriteTemplate, 'branch-fast-forward-write-folder', ['branch', 'fast-forward']),
    writeFolderGate(addWriteTemplate, 'cherry-pick-write-folder', ['cherry-pick']),
    {
      id: 'mcp-project-setup-user-scope',
      conditions: {domain: 'mcp', server: 'gate', tool: 'setup', fields: {'/scope': {exact: 'user'}}},
      requires_any: [{fields: {'/dry_run': {exact: true}}}],
      on_unmet: {decision: 'ask', message: 'gate setup with scope user writes agent configuration under the home directory outside the project.'},
    },
    {
      id: 'mcp-project-setup-remove',
      conditions: {domain: 'mcp', server: 'gate', tool: 'setup', fields: {'/remove': {exact: true}}},
      requires_any: [{fields: {'/dry_run': {exact: true}}}],
      on_unmet: {decision: 'ask', message: 'Removing Gate agent registrations modifies agent configuration files.'},
    },
    {
      id: 'mcp-write-project-boundary',
      conditions: {
        domain: 'mcp',
        server: 'gate',
        tool: {one_of: ['merge', 'rebase', 'cherry_pick', 'branch_fast_forward', 'setup']},
        fields: {'/project': {not: {exact: null}}},
      },
      requires_any: [
        {field_paths: {'/project': {absolute: true, path: {within: {root: 'write'}}}}},
        {tool: 'rebase', field_paths: {'/project': {absolute: true, path: {within: {root: 'read'}}, accept: 'verified_main_checkout'}}},
        {tool: 'merge', fields: {'/ff_only': {exact: true}}, field_paths: {'/project': {absolute: true, path: {within: {root: 'read'}}, accept: 'verified_main_checkout'}}},
      ],
      on_unmet: {decision: 'ask', message: 'Select an approved writable project folder for mutating Gate operations.'},
    },
  );

  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands.find(command => command.name === 'gate').rule_ids.push(...newCliRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const replacedCases = [
  'current-cli-one-setup-hub-user-recommended',
  'current-mcp-one-setup-hub-user-recommended',
];
export const caseFiles = async () => [
  ...(await retainedCases(previous, [])).map(document => ({
    ...document,
    cases: document.cases.filter(row => !replacedCases.includes(row.name)),
  })),
  interfaceHardeningCases,
].map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/gate ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Gate 0.47.0.

- Hidden internal commands \`gate guard\`, \`gate mcp __worker\` and
  \`gate mcp __publish-installation\` now ask for review instead of falling
  through to \`unlisted\`, while keeping built-in help (\`--help\` / \`-h\`) Allow.
- \`gate branch --delete\` and \`gate branch -d\` / \`--delete\` combined with
  \`-f\` / \`--force\` on a \`--remote\` now follow \`remote_branch_deletion\` and
  always ask before force-deleting \`main\` or \`master\`, matching \`gate branch -D\`.
- Leading \`-C\` now checks write roots alongside \`--project\` on CLI write rules
  (including \`gate rm --cached\`), and \`setup\`, \`discard\`, \`merge\`, \`rebase\`,
  \`branch fast-forward\`, \`cherry-pick\` and \`branch -d/-D/--delete\` enforce
  writable working-directory preconditions.
- \`gate setup --agent hub\` and MCP \`setup\` ask on \`--scope user\` / \`scope: "user"\`
  or \`--remove\` / \`remove: true\`. (Tightened from Allow in 0.4.1 because
  \`--scope user\` writes \`$HOME/.hub/mcp/gate.yml\` outside approved project
  folders; use \`--scope project\` / \`scope: "project"\` for project-scoped setup,
  which stays Allow.)
- Mutating MCP tools (\`merge\`, \`rebase\`, \`cherry_pick\`, \`branch_fast_forward\`,
  \`setup\`) check \`/project\` against approved write folders (preserving verified
  main checkout for \`rebase\` and fast-forward \`merge\`).
- Explicit CLI rules cover \`gate cherry-pick\`, and CLI/MCP input-file checks
  now exclude \`.env\` and \`.mcp.json\`.

## Retirement status

The retained legacy forms below were first verified absent in published Gate
0.39.0, with eight subsequent published feature releases through 0.47.0
(0.40.0, 0.41.0, 0.42.0, 0.43.0, 0.44.0, 0.45.0, 0.46.0, 0.47.0; patches
excluded; eligible since 0.42.0). They remain retained for compatibility with
older Gate installations:

- MCP \`gate_docs_list\`, \`gate_docs_read\`, \`gate_docs_search\` (replaced by
  \`docs_list\`, \`docs_read\`, \`docs_search\`).
- CLI \`gate relocate\`, \`gate worktree repair\`, MCP \`worktree_repair\`,
  \`.gate/tasks/\` worktree paths, legacy \`box\` agent references, and MCP
  \`dry_run\` rules (replaced by \`*_preview\` tools).

${executablePrefixGuide(['gate'])}

Everything else carries forward from [0.4.1](../0.4.1/README.md).

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-interface-hardening.test.mjs\`.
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
