// Review Hub 0.83.0's `hub lint` command and `lint` MCP tool. Both read agent
// instructions, skills and definitions in the selected project and report
// findings. They write nothing, start nothing and stay offline, and Hub itself
// refuses a path that resolves outside the project, so they are Allowed in
// every profile like `config check` and `status`. Before, the fallbacks asked
// about them outside Loose.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {foregroundCases} from './foreground-cases.mjs';
import {addTraceRules} from './build-agent-traces.mjs';
import {traceCases} from './trace-cases.mjs';

export const previous = packDirectory('hub', '0.1.28');
export const version = '0.1.29';
export const directory = packDirectory('hub', version);

const everywhere = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const reason = 'Check agent instructions, skills and definitions in the selected project; changes nothing.';

export async function hubLintPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const at = id => pack.rules.findIndex(rule => rule.id === id);
  // Attachment flags do not change launch authority. Keep checking named prompt
  // files while tolerating unrelated options, rather than allowing each new flag.
  pack.rules[at('agent-start-files')].requirements.argument_paths.grammar.unknown_options = 'skip';
  // The CLI rules take the executable, project options and working folder of
  // `config check`, the sibling that also only reads project configuration.
  const cli = ['config-check', 'config-check-help', 'config-check-help-short'].map(id => {
    const rule = structuredClone(pack.rules[at(id)]);
    rule.id = id.replace('config-check', 'lint');
    const {values} = rule.conditions.arguments;
    rule.conditions.arguments.values = ['lint', ...values.slice(2)];
    if (id === 'config-check') rule.reason = reason;
    return rule;
  });
  pack.rules.splice(at('config-check-help-short') + 1, 0, ...cli);
  pack.rules.splice(at('mcp-report_list') + 1, 0,
    {id: 'mcp-lint', conditions: {domain: 'mcp', server: 'hub', tool: 'lint'}, decision: everywhere, reason});
  pack.rules[at('mcp-unlisted')].conditions.tool.not.one_of.push('lint');
  pack.mcp_integrations.hub.permissions = Object.fromEntries(
    Object.entries({...pack.mcp_integrations.hub.permissions, lint: 'allow'}).sort(([a], [b]) => (a < b ? -1 : 1)));
  return addTraceRules(pack);
}

const profiles = ['loose', 'recommended', 'strict'];
const connection = {transport: {type: 'defaults', pack: 'canonic/hub', integration: 'hub'},
  agents: {claude: 'hub', codex: 'hub'}, packs: {'canonic/hub': 'hub'}};
const unlisted = {loose: 'allow', recommended: 'ask', strict: 'ask'};
const cliInputs = [
  ['project', ['lint'], everywhere],
  ['json', ['--json', 'lint'], everywhere],
  ['selected-project', ['lint', '--project', '.', '--strict'], everywhere],
  ['filtered', ['lint', '--path', '.claude/skills', '--path', 'AGENTS.md', '--agent', 'codex', '--severity', 'error'], everywhere],
  ['malformed', ['lint', '--severity'], everywhere],
  ['help', ['lint', '--help'], everywhere],
  ['neighbor', ['lint-everything'], unlisted],
];
const mcpInputs = [
  ['lint', 'project', {}, everywhere],
  ['lint', 'filtered', {paths: ['.claude/skills', 'AGENTS.md'], agents: ['codex'], severity: 'error', strict: true}, everywhere],
  ['lint', 'malformed', {severity: 'loud'}, everywhere],
  ['lint_fix', 'neighbor', {}, unlisted],
];
export const lintCases = {schema_version: 1, cases: [...profiles.flatMap(profile => [
  ...cliInputs.map(([name, args, expected]) => ({
    name: `cli-lint-${name}-${profile}`, profile, argv: ['hub', ...args], expected: expected[profile]})),
  ...mcpInputs.map(([tool, name, args, expected]) => ({
    name: `mcp-${tool}-${name}-${profile}`, profile, mcp: {hub: connection},
    input: {kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {}}, expected: expected[profile]})),
]), ...foregroundCases, ...traceCases.cases]};

export const guide = `# canonic/hub ${version}

Requires Shield \`>=0.82.0, <1.0.0\`.

\`hub lint\` and the \`lint\` MCP tool, added in Hub 0.83.0, are allowed in every
profile. They check agent instructions, skills and definitions for size limits,
schema errors and broken links, and change nothing. Hub refuses a path that
resolves outside the selected project. The MCP tool also gets a native Allow,
like every other Hub tool, so the agent does not prompt for it.

The pack names the 126 tools of the reviewed Hub MCP catalog and the retained
\`agent_run_relay\`. A tool a later Hub adds keeps the agent's own prompt until a
pack update reviews it. Updating from 0.1.28 adds three Allow permissions.

Hub 0.83.0 returns \`agent_run\` results through MCP Tasks. Its name, effects and
decision are unchanged.

Local CLI agent starts attach in the foreground by default. \`--background\`
returns the launch result instead; MCP starts remain in the background. Both
CLI modes retain Allow in every profile, with prompt files restricted to
approved readable paths away from credentials and agent settings.

The \`trace_list\` and \`trace_show\` MCP tools read retained spans in the selected
project and are allowed in every profile, with native Allow permissions.
\`hub trace list\`, \`hub trace show\` and \`hub trace prune\` previews are allowed
in every profile. Reading traces across registered local projects with
\`--all-projects\` requires review. Applying retention with \`trace prune --yes\`
permanently removes inactive records past the configured age; Loose and
Recommended allow it, and Strict asks. Project and configuration arguments must
stay in approved read folders away from credentials and agent settings.
Assignment tags change metadata and preserve agent-start permissions and
prompt-file protections. Existing run-report decisions remain available.

${executablePrefixGuide(['hub'])}

Other decisions follow [0.1.28](../0.1.28/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-lint.test.mjs tests/packs/hub/hub-agent-traces.test.mjs\`.
`;

export const lintCaseFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  const pack = await hubLintPack();
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const known = new Set(old.rules.map(rule => rule.id));
  const added = pack.rules.filter(rule => rule.conditions?.domain === 'argv' && !known.has(rule.id));
  const commands = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of commands.commands) command.rule_ids.push(...added.map(rule => rule.id));
  await writeFile(new URL('commands.json', directory), JSON.stringify(commands, null, 2) + '\n');
  await writeFile(new URL(await lintCaseFile(), directory), JSON.stringify(lintCases, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
