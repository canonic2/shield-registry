// Testrun 0.3.3 hardens host-path checks and option parsing against Testrun 0.32.0:
// - MCP `suite_run` and `snapshot_accept` check `/config` against approved read roots.
// - CLI and MCP program `connect` check `--root`/`/root` (write) and
//   `--config`/`/config` (read).
// - `connect` and `act` review grammars list every value-taking option so a
//   `--help` or `-h` passed as an option value cannot bypass `program_connections`
//   or `program_input` when set to `ask`.
// - `snapshot accept`, `snapshot_accept`, `suite_run` with `updateSnapshots: true`,
//   and `project_start` check their written roots/goals against write roots.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {programPathCases} from './program-paths-cases.mjs';

export const previous = packDirectory('testrun', '0.3.2');
export const version = '0.3.3';
export const directory = packDirectory('testrun', version);

const kinds = ['cli', 'local-cli', 'home-cli'];
const leading = {flags: ['--json'], values: ['--target'], interleaved: true};
const write = {path: {within: {root: 'write'}}};
const read = {path: {within: {root: 'read'}}};
const present = {not: {exact: null}};

const connectValueOptions = [
  '--target', '--program', '--url', '--header', '--root', '--config', '--project', '--fixture', '--param',
  '--service', '--env', '--cwd', '--size', '--stdin', '--wait-ms', '--protocol', '--engine', '--mode',
  '--context', '--proxy', '--channel', '--profile', '--borrowed-profile', '--attach', '--attachment-credential',
  '--attachment-ca', '--adopt-context', '--microphone-fixture', '--camera-fixture', '--android-capture',
  '--window', '--control-path', '--app-id', '--runner-team-id', '--runner-bundle-id',
];
const actValueOptions = ['--action-id', '--timeout-ms', '--profile'];

export const addedPreconditions = [
  'mcp-suite-config',
  'mcp-snapshot-goals',
  'mcp-suite-update-goals',
  'mcp-connect-root',
  'mcp-connect-config',
  ...kinds.map(kind => `${kind}-connect-program-paths`),
];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  // 1. Complete value-taking option lists on program connect/act reviews so
  //    `--help` or `-h` passed as an option value cannot bypass `ask`.
  for (const kind of kinds) {
    const connect = findEntry(pack.rules, `${kind}-testrun-program-connect`);
    const existingConnectValues = connect.conditions.arguments.values;
    const kindSpec = existingConnectValues.find(entry => typeof entry === 'object' && entry.name === '--kind') ?? {name: '--kind'};
    connect.conditions.arguments.values = [kindSpec, ...connectValueOptions];

    const act = findEntry(pack.rules, `${kind}-testrun-program-act`);
    for (const option of actValueOptions) {
      if (!act.conditions.arguments.values.includes(option)) act.conditions.arguments.values.push(option);
    }

    // 2. `snapshot accept` writes `.snap` beside each goal operand.
    const snapshotPaths = findEntry(pack.preconditions, `${kind}-snapshot-paths`);
    snapshotPaths.requires_any[0].argument_paths.operands = structuredClone(write);

    // 3. Program `connect` checks `--root` (write) and `--config` (read) when passed.
    const base = findEntry(pack.rules, `${kind}-testrun`);
    const connectPathGrammar = {
      kind: 'options',
      prefix: ['connect'],
      leading: structuredClone(leading),
      flags: ['--json', '--help', '-h', '--no-build', '--disposable-profile', '--download-runtime', '--boot', '--setup', '--prepare-support'],
      values: ['--target', '--kind', '--root', '--config'],
      operands: true,
      unknown_options: 'skip',
    };
    pack.preconditions.push({
      id: `${kind}-connect-program-paths`,
      conditions: {
        domain: 'argv',
        executable: structuredClone(base.conditions.executable),
        arguments: {...structuredClone(connectPathGrammar), require_any: ['--root', '--config']},
      },
      requires_any: [{
        argument_paths: {
          grammar: connectPathGrammar,
          options: {
            '--root': structuredClone(write),
            '--config': structuredClone(read),
          },
        },
      }],
      on_unmet: {decision: 'ask', message: 'Name program roots inside approved write folders and configuration files inside approved read folders.'},
    });
  }

  // 4. `project_start` runs project tasks/builds inside `root`/`project`.
  for (const id of ['path-project_start-root', 'path-project_start-project']) {
    const rule = findEntry(pack.rules, id);
    const field = id.endsWith('-root') ? '/root' : '/project';
    rule.requirements.field_paths[field].path.within = {root: 'write'};
  }

  // 5. MCP preconditions for suite/snapshot `/config`, snapshot write goals,
  //    and program `connect` `/root` and `/config`.
  const suiteGoals = findEntry(pack.preconditions, 'mcp-suite-goals');
  suiteGoals.conditions.tool = 'suite_run';

  const mcpCond = (tool, fields) => ({domain: 'mcp', server: 'testrun', tool, fields});
  const suiteUnmet = {decision: 'ask', message: 'Name goals, projects, configuration and report folders inside the approved folders.'};
  const connectUnmet = {decision: 'ask', message: 'Name program roots inside approved write folders and configuration files inside approved read folders.'};

  pack.preconditions.push(
    {
      id: 'mcp-suite-config',
      conditions: mcpCond({one_of: ['suite_run', 'snapshot_accept']}, {'/config': present}),
      requires_any: [{field_paths: {'/config': {...structuredClone(read), relative_to: 'project'}}}],
      on_unmet: suiteUnmet,
    },
    {
      id: 'mcp-snapshot-goals',
      conditions: mcpCond('snapshot_accept', {'/goals': present}),
      requires_any: [{field_paths: {'/goals': {...structuredClone(write), relative_to: 'project', each: ''}}}],
      on_unmet: suiteUnmet,
    },
    {
      id: 'mcp-suite-update-goals',
      conditions: mcpCond('suite_run', {'/updateSnapshots': {exact: true}, '/goals': present}),
      requires_any: [{field_paths: {'/goals': {...structuredClone(write), relative_to: 'project', each: ''}}}],
      on_unmet: suiteUnmet,
    },
    {
      id: 'mcp-connect-root',
      conditions: mcpCond('connect', {'/root': present}),
      requires_any: [{field_paths: {'/root': {...structuredClone(write), relative_to: 'project'}}}],
      on_unmet: connectUnmet,
    },
    {
      id: 'mcp-connect-config',
      conditions: mcpCond('connect', {'/config': present}),
      requires_any: [{field_paths: {'/config': {...structuredClone(read), relative_to: 'project'}}}],
      on_unmet: connectUnmet,
    },
  );

  return pack;
}

export async function buildInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  const setupIds = kinds.flatMap(kind => [
    `${kind}-setup-paths`, `${kind}-setup-preview-paths`, `${kind}-mcp-setup-paths`, `${kind}-mcp-setup-preview-paths`,
  ]);
  for (const {rule_ids: ids} of inventory.commands) {
    for (const id of setupIds) {
      if (!ids.includes(id)) ids.push(id);
    }
  }
  return `${JSON.stringify(inventory, null, 2)}\n`;
}

export const caseFiles = async () => [...await caseDocuments(previous), programPathCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/testrun ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Testrun 0.32.0.

- MCP \`suite_run\` and \`snapshot_accept\` now check \`/config\` against approved
  read folders, matching CLI \`suite run --config\` and \`snapshot accept --config\`.
- CLI and MCP \`connect\` now check \`--root\`/\`/root\` against approved write
  folders and \`--config\`/\`/config\` against approved read folders.
- \`connect\` and \`act\` review grammars now declare every value-taking option so
  \`--help\` or \`-h\` passed as an option value cannot bypass
  \`program_connections: ask\` or \`program_input: ask\`. Real \`--help\` and \`-h\`
  flags stay Allow.
- \`snapshot accept\`, \`snapshot_accept\`, \`suite_run\` with \`updateSnapshots: true\`
  and \`project_start\` check their written roots and goal paths against approved
  write folders.

## Retirement status

The retained legacy forms below were first verified absent in published Testrun
0.20.0, with ten subsequent published feature releases through 0.32.0 (0.23.0,
0.24.0, 0.25.0, 0.26.0, 0.27.0, 0.28.0, 0.29.0, 0.30.0, 0.31.0, 0.32.0; patch
0.23.1 excluded; eligible since 0.25.0). They remain retained for compatibility
with older Testrun installations:

- \`testrun_docs_list\`, \`testrun_docs_search\`, \`testrun_docs_read\` (replaced by
  \`docs_list\`, \`docs_search\`, \`docs_read\`).
- \`project_init_preview\` \`planDigest\`, \`storage_apply\` boolean \`replace\`, and
  legacy \`project_init\` \`dryRun\` / \`offset\` / \`--start-line\` fixtures.

All other host-file checks, self-update rules, settings and published tools
carry forward from [0.3.2](../0.3.2/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-paths.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    guide: guide(),
    commands: await buildInventory(),
  });
}

if (isMain(import.meta.url)) await build();
