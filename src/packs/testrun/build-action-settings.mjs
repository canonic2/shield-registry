// Testrun 0.3.0: let settings decide whether connecting a program, running
// goal suites and accepting snapshots ask, as `program_input` does for input.
// The folders a suite or snapshot command names are checked with either value.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, allows, asks, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('testrun', '0.2.26');
export const version = '0.3.0';
export const directory = packDirectory('testrun', version);

export const settings = {
  program_connections: actionSetting('Let the agent start programs and connect to MCP servers through Testrun without asking?',
    'Whether connect asks first when it starts a command, terminal or MCP program, or contacts an MCP server. Shield does not check the program that Testrun starts.'),
  suite_runs: actionSetting('Let the agent run Testrun goal suites without asking?',
    'Whether suite run and the suite_run MCP tool ask first. A suite starts the programs and fixtures its goals name. Folders outside the approved ones ask with either value.'),
  snapshot_updates: actionSetting('Let the agent update expected Testrun snapshots without asking?',
    'Whether replacing expected snapshots asks first, through snapshot accept, the snapshot_accept MCP tool, or a suite run that updates snapshots.'),
};

const kinds = ['cli', 'local-cli', 'home-cli'];
const cliRule = (kind, name) => `${kind}-testrun-program-${name}`;
export const changedRules = [...kinds.flatMap(kind => ['connect', 'suite', 'snapshots'].map(name => cliRule(kind, name))),
  'mcp-program-connect', 'mcp-program-suite-run', 'mcp-program-snapshot-accept'];
export const changedGates = [];
export const addedRules = [...kinds.map(kind => cliRule(kind, 'suite-snapshots')),
  'mcp-program-suite-snapshots', 'mcp-suite_run', 'mcp-snapshot_accept'];
export const addedGates = [...kinds.flatMap(kind => [`${kind}-suite-paths`, `${kind}-snapshot-paths`]),
  'mcp-suite-root', 'mcp-suite-goals', 'mcp-suite-report'];

const flags = ['--json', '--update-snapshots', '--no-keep-failed', '--help', '-h'];
const values = ['--target', '--root', '--project', '--config', '--arg', '--tag', '--filter', '--shard', '--jobs', '--retries',
  '--report-dir', '--name'];
const write = {path: {within: {root: 'write'}}};
const read = {path: {within: {root: 'read'}}};
const onUnmet = {decision: 'ask', message: 'Name goals, projects and report folders inside the approved folders.'};
const leading = {flags: ['--json'], values: ['--target'], interleaved: true};
const grammar = prefix => ({kind: 'options', prefix, leading, flags, values, operands: true, unknown_options: 'skip'});

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  if (!pack.capabilities.includes('preconditions-v1')) pack.capabilities.push('preconditions-v1');
  const {rules} = pack;
  const reason = 'Replace expected snapshots while running the suite.';
  const added = [];
  const gates = [];
  for (const kind of kinds) {
    const {domain, executable} = findEntry(rules, cliRule(kind, 'suite')).conditions;
    added.push({id: cliRule(kind, 'suite-snapshots'), when: asks('snapshot_updates'), decision: 'ask', reason,
      conditions: {domain, executable, arguments: {...grammar(['suite', 'run']), require_any: ['--update-snapshots'], forbid: ['--help', '-h']}}});
    for (const [name, prefix] of [['suite', ['suite', 'run']], ['snapshot', ['snapshot', 'accept']]])
      gates.push({id: `${kind}-${name}-paths`, conditions: {domain, executable, arguments: {kind: 'prefix', leading, values: prefix}},
        requires_any: [{argument_paths: {grammar: grammar(prefix), operands: read,
          options: {'--root': write, '--config': read, '--report-dir': write}}}], on_unmet: onUnmet});
  }
  const mcp = (tool, fields) => ({domain: 'mcp', server: 'testrun', tool, ...(fields ? {fields} : {})});
  const present = {not: {exact: null}};
  added.push({id: 'mcp-program-suite-snapshots', when: asks('snapshot_updates'), decision: 'ask', reason,
    conditions: mcp('suite_run', {'/updateSnapshots': {exact: true}})},
  // No other rule allows these MCP tools, so the default needs its own Allow.
  {id: 'mcp-suite_run', when: allows('suite_runs'), decision: 'allow', reason: 'Run goal suites in an approved project.', conditions: mcp('suite_run')},
  {id: 'mcp-snapshot_accept', when: allows('snapshot_updates'), decision: 'allow', reason: 'Accept pending snapshots in an approved project.',
    conditions: mcp('snapshot_accept')});
  const field = (id, tool, name, check) => ({id, conditions: mcp(tool, {[name]: present}),
    requires_any: [{field_paths: {[name]: check}}], on_unmet: onUnmet});
  const suiteTools = {one_of: ['suite_run', 'snapshot_accept']};
  gates.push(field('mcp-suite-root', suiteTools, '/root', {...write, relative_to: 'project'}),
    field('mcp-suite-goals', suiteTools, '/goals', {...read, relative_to: 'project', each: ''}),
    field('mcp-suite-report', 'suite_run', '/reportDir', {...write, relative_to: 'project'}));
  pack.preconditions = [...pack.preconditions ?? [], ...gates];

  reviewWhen(rules, 'program_connections', [...kinds.map(kind => cliRule(kind, 'connect')), 'mcp-program-connect']);
  reviewWhen(rules, 'suite_runs', [...kinds.map(kind => cliRule(kind, 'suite')), 'mcp-program-suite-run']);
  reviewWhen(rules, 'snapshot_updates', [...kinds.map(kind => cliRule(kind, 'snapshots')), 'mcp-program-snapshot-accept']);
  rules.push(...added);
  return pack;
}

/** The command index with the new CLI rules. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const command = index.commands.find(({name}) => name === 'testrun');
  command.rule_ids.push(...addedRules.filter(id => !id.startsWith('mcp-')));
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# canonic/testrun ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Three new settings decide whether common Testrun actions ask, from the CLI and
over MCP. Each is \`allow\` by default; choose \`ask\` to review every request, as
0.2.26 did. They join \`program_input\`, which covers input sent to a connected
program.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`program_connections\` | \`connect --kind command\`, \`terminal\` or \`mcp\` | None |
| \`suite_runs\` | \`suite run\` and \`suite_run\` | A root, goal, configuration or report folder outside the approved folders |
| \`snapshot_updates\` | \`snapshot accept\`, \`snapshot_accept\`, and a suite run with \`--update-snapshots\` or \`updateSnapshots\` | A root, goal or configuration outside the approved folders |

A connected program, and the programs and fixtures a suite starts, run without
Shield checking them. Set \`program_connections\` or \`suite_runs\` to \`ask\` to
decide which ones run. \`disconnect --save-goal\` still asks.

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Everything else carries forward from [0.2.26](../0.2.26/README.md).

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
