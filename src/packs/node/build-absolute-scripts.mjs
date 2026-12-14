// Node 0.6.13: resolved project scripts (#99) and Codex executable handoff.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {projectFile} from './build-everyday.mjs';
import {absoluteScriptCases} from './absolute-script-cases.mjs';
import {completeExecutablePrefixes} from '../shared/executable-prefix-coverage.mjs';

export const version = '0.6.13';
export const previous = packDirectory('node', '0.6.12');
export const directory = packDirectory('node', version);

export async function nodeAbsoluteScriptsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = '>=0.83.0, <1.0.0';
  pack.capabilities = [...pack.capabilities, 'argument-path-indices-v1', 'codex-executable-prefixes-v1'].sort();
  pack.codex_executable_prefixes = [['node']];
  const rule = pack.rules.find(rule => rule.id === 'node-project-script');
  // Keep the relative spelling's grammar, and add native absolute paths. Path
  // observation, rather than this lexical match, establishes project scope.
  const absolute = String.raw`(?:/|[A-Za-z]:[\\/]|\\\\)[^\x00\r\n]+\.(?:js|cjs|mjs|ts|cts|mts)`;
  rule.conditions.arguments.prefix = [{regex: `(?:${projectFile}|${absolute})`}];
  rule.requirements = {argument_paths: {
    grammar: {kind: 'options', prefix: [], flags: [], values: [], operands: true, parse: 'stop_at_operand'},
    operand_indices: [0], operands: {path: {within: {root: 'project'}}},
  }};
  rule.on_unmet = {decision: 'ask', message: 'Run a script whose path resolves inside the project. Scripts outside it require review.'};
  const grammar = {kind: 'options', prefix: [], flags: [], values: [], parse: 'stop_at_operand',
    operands: {match: {not: {regex: '(?s)(?:-e|-p|-r|--(?:eval|print|require|import|loader|experimental-loader)(?:=.*)?)'}}, min: 1, max: 256}};
  pack.rules.push({id: 'node-trusted-project-script', decision: structuredClone(rule.decision), trust_execution: true,
    reason: 'Run the existing project script, including its imports and child processes; Strict asks.',
    conditions: {domain: 'argv', executable: structuredClone(rule.conditions.executable),
      cwd: {within: {root: 'project'}}, arguments: grammar,
      environment: {unset_or_empty: ['NODE_OPTIONS']},
      argument_paths: {grammar, operand_indices: [0], operands: {kind: 'file',
        path: {within: {root: 'project'}, match: {regex: '(?s).+\\.(?:js|cjs|mjs|ts|cts|mts)'}}}}}});
  return completeExecutablePrefixes(pack, JSON.parse(await readFile(new URL('commands.json', previous))));
}

export async function nodeAbsoluteScriptsInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  const pack = await nodeAbsoluteScriptsPack();
  const rule = pack.rules.at(-1);
  for (const command of inventory.commands)
    if (rule.conditions.executable.one_of.includes(command.name)) command.rule_ids.push(rule.id);
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;
const guide = `# Node permissions ${version}

Requires Shield 0.85.0 or later with \`argument-path-indices-v1\` and
\`codex-executable-prefixes-v2\`.

Shield publishes Codex executable prefixes for Node, package managers, runners
and every other declared CLI tool and alias. Codex hands those
commands to Shield without a separate sandbox approval for each script. Shield
still evaluates the full invocation: inline code, preloads, outside scripts and
other requests requiring review retain their decisions. This prefix does not
grant trusted execution to arbitrary scripts or child processes.

\`node FILE [ARGS...]\` accepts relative and absolute script paths ending in
\`.js\`, \`.cjs\`, \`.mjs\`, \`.ts\`, \`.cts\` or \`.mts\` when the script resolves
inside the project. Loose and Recommended allow; Strict asks. For example,
\`node tools/check.mjs status\` and \`node /work/acme/tools/check.mjs status\`
have the same decision when \`/work/acme\` is the project.

An existing script can execute through the native shell hook when \`NODE_OPTIONS\`
is observed empty or unset and the working directory is inside the project.
This trusts the script's imports and child processes, including future changes
to that code. Strict still asks. Missing scripts retain their preview decision,
but do not gain execution trust.

Only the first operand selects the script. Later arguments belong to that
script, and are not interpreted as script paths. The check follows symlinks;
a link to code outside the project asks, for either path spelling. Inline code,
preloads and scripts outside the project keep their review. A path check does
not restrict the script's imports, child processes or runtime file access.

Other decisions follow [0.6.12](../0.6.12/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-absolute-scripts.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('commands.json', directory), JSON.stringify(await nodeAbsoluteScriptsInventory(), null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await nodeAbsoluteScriptsPack()) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(absoluteScriptCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
