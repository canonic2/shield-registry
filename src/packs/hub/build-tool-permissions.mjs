// Give every Hub MCP tool a native Allow, so agents leave each call to Shield's
// policy, which keeps its Asks and strict-profile refusals, and review Hub's
// read-only report tools by name.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

export const previous = packDirectory('hub', '0.1.27');
export const version = '0.1.28';
export const directory = packDirectory('hub', version);

// Hub's current MCP catalog adds `report_list` and `report_show`. They read
// saved foreground-run reports (timing, execution tree, token counters) for
// the selected project, like `task_show` and `workspace_show`, and change
// nothing, so they join the read-only tools Allowed in every profile. Before,
// the `mcp-unlisted` fallback asked about them outside Loose.
export const reportTools = ['report_list', 'report_show'];
export const reportRule = {
  id: 'mcp-report_list',
  conditions: {domain: 'mcp', server: 'hub', tool: {one_of: reportTools}},
  decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
};

// Hub's CLI adds the same reports as `hub report list|show|delete|prune`.
// `list` and `show` read; `delete ID` and `prune` only preview without `--yes`
// and permanently remove saved reports with it. The rules follow `workspace
// data-reset`: the preview is Allowed and the destructive flag is decided
// separately, here as Allow in Loose and Recommended and Ask in Strict, like
// other removals of Hub-owned records. Before, the `unlisted` fallback asked
// about every form outside Loose.
export const reportCommands = ['list', 'show', 'delete', 'prune'].map(leaf => ['report', leaf]);
const executable = {one_of: ['hub', '/usr/bin/hub', '/usr/local/bin/hub', '/opt/homebrew/bin/hub', '~/.local/bin/hub',
  'hub.exe']};
const leading = {flags: ['--json'], values: ['--project', '--config', '--agent-config'], interleaved: true};
const cwd = {within: {root: 'write'}};
export const reportCliRules = [
  {id: 'report-read', conditions: {domain: 'argv', executable,
    arguments: {kind: 'prefix', leading, values: ['report', {one_of: ['list', 'show']}]}, cwd},
  decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
  reason: 'List or show saved foreground agent reports.'},
  {id: 'report-remove-preview', conditions: {domain: 'argv', executable,
    arguments: {kind: 'prefix', leading, values: ['report', {one_of: ['delete', 'prune']}]}, cwd},
  decision: {loose: 'allow', recommended: 'allow', strict: 'allow'},
  reason: 'Preview which saved agent reports Hub would delete.'},
  {id: 'report-remove-yes', conditions: {domain: 'argv', executable,
    arguments: {kind: 'options', leading, prefix: ['report', {one_of: ['delete', 'prune']}], flags: ['--json', '--yes'],
      values: ['--project', '--config', '--agent-config'], operands: true, unknown_options: 'skip',
      require_any: ['--yes']}, cwd},
  decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
  reason: 'Delete saved foreground agent reports.'},
];

const profiles = ['loose', 'recommended', 'strict'];
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
const reportId = '0123456789abcdef0123456789abcdef';
const cliInputs = [
  ['list', ['report', 'list'], 'allow'],
  ['list-filtered', ['report', 'list', '--agent', 'claude', '--outcome', 'completed', '--json'], 'allow'],
  ['show', ['report', 'show', reportId], 'allow'],
  ['show-project', ['report', '--project', '.', 'show', reportId, '--json'], 'allow'],
  ['delete-preview', ['report', 'delete', reportId], 'allow'],
  ['prune-preview', ['report', 'prune', '--json'], 'allow'],
  ['delete-yes', ['report', 'delete', reportId, '--yes'], {strict: 'ask'}],
  ['prune-yes', ['report', 'prune', '--yes'], {strict: 'ask'}],
];
const reportInputs = [
  ['report_list', 'all', {}],
  ['report_list', 'filtered', {agent: 'claude', outcome: 'completed', limit: 10}],
  ['report_list', 'project', {project: '.'}],
  ['report_show', 'id', {id: '0123456789abcdef0123456789abcdef'}],
  ['report_show', 'project', {id: '0123456789abcdef0123456789abcdef', project: '.'}],
];
// Fixtures for the report tools, published beside the retained 0.1.27 sets.
export const reportCases = {schema_version: 1, cases: profiles.flatMap(profile => [
  ...reportInputs.map(([tool, variant, args]) => ({
    name: `mcp-tool-${tool}-${variant}-${profile}`, profile, mcp: {hub: connection},
    input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}, expected: 'allow',
  })),
  ...cliInputs.map(([variant, args, expected]) => ({
    name: `cli-report-${variant}-${profile}`, profile, argv: ['hub', ...args],
    expected: typeof expected === 'string' ? expected : expected[profile] ?? 'allow',
  })),
])};

// The `mcp-unlisted` rule excludes every tool the pack decides by name,
// including the retained `agent_run_relay`; that is the pack's MCP tool
// inventory. No Hub MCP rule denies a whole tool in any profile (strict
// refuses only `workspace_remove` calls that discard or forget), so each one is
// a native Allow.
export const toolNames = pack =>
  [...pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of].sort();

export async function hubToolPermissionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Shield 0.81.0 adds mcp-tool-permissions-v1, but only 0.82.0 admits more
  // than 64 tools per integration.
  pack.engines.shield = '>=0.82.0, <1.0.0';
  pack.capabilities = [...pack.capabilities, 'mcp-tool-permissions-v1'].sort();
  const readOnly = pack.rules.findIndex(rule => rule.id === 'mcp-workspace_list');
  pack.rules.splice(readOnly + 1, 0, structuredClone(reportRule));
  pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of.push(...reportTools);
  const dataReset = pack.rules.findIndex(rule => rule.id === 'workspace-data-reset-confirm');
  pack.rules.splice(dataReset + 1, 0, ...structuredClone(reportCliRules));
  pack.mcp_integrations.hub.permissions = Object.fromEntries(toolNames(pack).map(tool => [tool, 'allow']));
  return pack;
}

export const guide = `# canonic/hub ${version}

Requires Shield \`>=0.82.0, <1.0.0\`, the first release that admits more
than 64 \`mcp-tool-permissions-v1\` tools per integration.

Shield publishes an exact Allow permission for every Hub MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Hub tools;
Shield's policy decides each call. Shield still asks, in each profile where
earlier releases asked, before Compose checks, lenient config checks, private
process output, proxy endpoint, route and connection changes, and non-default
proxy controllers, and the strict profile still asks before workspace, task,
process and plugin changes and refuses \`workspace_remove\` calls that discard
changes or forget the workspace.

Claude Code shows those Asks as its own prompt. Codex refuses them with a
one-time \`request_approve\` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

Hub's \`report_list\` and \`report_show\` read saved foreground-run reports
for the selected project and change nothing. They are allowed in every profile,
like \`task_show\` and \`workspace_show\`; earlier releases asked about them
outside Loose as unlisted tools.

The CLI forms are reviewed too. \`hub report list\` and \`hub report show ID\`
are allowed in every profile. \`hub report delete ID\` and \`hub report prune\`
without \`--yes\` only preview and are allowed; with \`--yes\` they permanently
delete saved reports, which Loose and Recommended allow and Strict asks about.
Earlier releases asked about every \`hub report\` form outside Loose.

The permissions cover the 123 tools of Hub's current MCP catalog and the
retained \`agent_run_relay\`. A tool a later Hub adds keeps the agent's own
prompt until a pack update reviews it. Updating from 0.1.27 adds these 124
Allow permissions; the pack review lists each one.

${executablePrefixGuide(['hub'])}

See [0.1.26](../0.1.26/README.md) and earlier guides for command and tool
policy.

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-tool-permissions.test.mjs\`.
`;

// The retained fixture files, then one more for the report tools.
export const reportCaseFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL(await reportCaseFile(), directory), JSON.stringify(reportCases, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await hubToolPermissionsPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
