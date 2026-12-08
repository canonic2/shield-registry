// Preserve the published Testrun policy while reviewing new program effects.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {programCases} from './program-cases.mjs';
import {addCodexExecutablePrefixes, executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

const previous = packDirectory('testrun', '0.2.19');
export const version = '0.2.20';
export const destination = packDirectory('testrun', version);
const executables = ['cli-testrun', 'local-cli-testrun', 'home-cli-testrun'];
const target = {regex: '^(command|terminal|mcp):.+$'};
const leading = {flags: ['--json'], values: ['--target'], interleaved: true};
const programTarget = {name: '--target', match: target};
const review = {loose: 'ask', recommended: 'ask', strict: 'ask'};

function options(prefix, required, match, front = leading) {
  return {
    kind: 'options', prefix, leading: front, flags: ['--json'],
    values: required === '--target' ? [programTarget] : ['--target', {name: required, ...(match && {match})}],
    operands: true, unknown_options: 'skip', require_any: [required],
  };
}

const commands = [
  ['connect', options(['connect'], '--kind'), 'Review the program, environment and services Testrun will start or the MCP endpoint it will contact.'],
  ['act', options(['act'], '--target', null, {...leading, values: [programTarget]}), 'Review the input, signal or MCP request sent to the selected program.'],
  ['save', options(['disconnect'], '--save-goal'), 'Review the path and recorded session before saving a goal file.'],
  ['suite', {kind: 'prefix', leading, values: ['suite', 'run']}, 'Review the goal files, fixture setups and programs before running the suite.'],
  ['snapshots', {kind: 'prefix', leading, values: ['snapshot', 'accept']}, 'Review the pending changes before replacing expected snapshots.'],
];

const mcp = [
  ['connect', {'/kind': {text: {one_of: ['command', 'terminal', 'mcp']}}}, commands[0][2]],
  ['act', {'/targetId': {text: target}}, commands[1][2]],
  ['disconnect', {'/saveGoal': {not: {exact: null}}}, commands[2][2]],
  ['suite_run', {}, commands[3][2]],
  ['snapshot_accept', {}, commands[4][2]],
];

export async function programTargetPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const cliRules = executables.map(id => {
    const {conditions: {executable}, when} = pack.rules.find(rule => rule.id === id);
    return commands.map(([name, args, reason]) => ({
      id: `${id}-program-${name}`, reason, decision: review, ...(when && {when}),
      conditions: {domain: 'argv', executable, arguments: args},
    }));
  }).flat();
  const mcpRules = mcp.map(([tool, fields, reason]) => ({
    id: `mcp-program-${tool.replaceAll('_', '-')}`, reason, decision: review,
    conditions: {domain: 'mcp', server: 'testrun', tool, ...(Object.keys(fields).length && {fields})},
  }));
  // The final two tools are now explicitly covered rather than unlisted.
  const unlisted = pack.rules.find(rule => rule.id === 'mcp-unlisted');
  unlisted.conditions.tool.not.one_of.push('suite_run', 'snapshot_accept');
  pack.version = version;
  pack.capabilities.push('prefix-leading-v1');
  pack.rules.push(...cliRules, ...mcpRules);
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands) {
    for (const rule of cliRules) {
      if (executables.some(id => rule.id.startsWith(`${id}-program-`) && command.rule_ids.includes(id))) {
        command.rule_ids.push(rule.id);
      }
    }
  }
  return {pack: addCodexExecutablePrefixes(pack, ['testrun']), inventory};
}

export async function build() {
  const previousCases = await caseFileNames(previous);
  const {pack, inventory} = await programTargetPack();
  await mkdir(destination, {recursive: true});
  for (const file of ['LICENSE', ...previousCases]) {
    await copyFile(new URL(file, previous), new URL(file, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL(`cases-${previousCases.length + 1}.json`, destination),
    JSON.stringify(programCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), `# canonic/testrun ${version}

Testrun 0.22 can start commands, terminal programs and MCP clients. Shield asks
before opening those targets or sending them input. It also asks before running
goal files, accepting snapshots or saving a recorded session as a goal. Device
and browser policy carries forward from
[0.2.19](../0.2.19/README.md).

${executablePrefixGuide(['testrun'])}

Generate with \`npm run build:pack -- testrun\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-targets.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
