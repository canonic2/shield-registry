// Workbench 0.4.1, Testrun 0.2.19, Hub 0.1.25 and Gate 0.2.18 let a project
// opt into Codex host access for routine commands Shield already allows.
//
// Codex's sandbox can block a command from reaching its tool's manager or
// state outside the project, such as `workbench page screenshot` contacting the
// Workbench manager under `~/.canonic-workbench`, after Shield allowed it. The
// Docker pack's `codex_host_docker_version` shows the pattern: an opt-in choice
// setting, and a copy of the allowing rule that is active only with it and
// exports the Codex prefixes.
//
// Shield exports a prefix only from a rule whose executable and argument prefix
// are literals or `one_of` literals. The Workbench and Testrun CLI rules match
// any arguments, and Workbench matches its launchers by pattern, so their copies
// name the literal launchers, including `~/.local/bin`, and the exported
// command words. The Hub and Gate copies keep their source's executables and
// grammar and narrow its words to the exported commands.
//
// Shield still decides each full command, and every pack-level check still
// applies. A copy allows only where its source allows, so no decision changes.
// In Codex, Shield refuses a command a prefix covers instead of asking.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import { packDirectory } from './build-selector-compaction.mjs';
import { codexHostCases } from './codex-host-access-cases.mjs';
import { caseFileNames } from '../../validation/fixture-files.mjs';

// Prefixes that start with `~/` require Shield's home-folder spelling of Codex
// prefixes; published prefix packs already require 0.66.
export const engine = '>=0.66.1, <1.0.0';
const enabled = 'enabled';

const workbenchLaunchers = ['workbench', 'workbench.cmd', 'workbench.exe', '/usr/bin/workbench', '/usr/local/bin/workbench',
  '/opt/homebrew/bin/workbench', '~/.local/bin/workbench'];
const testrunLaunchers = ['testrun', 'testrun.exe', '/usr/bin/testrun', '/usr/local/bin/testrun', '/opt/homebrew/bin/testrun',
  '~/.local/bin/testrun'];
const workbenchCapture = ['screenshot', 'sheet', 'snapshot', 'console', 'check', 'inspect', 'compare'];
const testrunBrowser = ['connect', 'disconnect', 'cancel', 'status', 'list', 'doctor'];

// Each copy: [source rule, copy id, its conditions changes, the exported prefix
// words after the executable]. `executable` replaces the source's executables
// and `values` its argument words; the prefix names the copy's executables.
export const packs = {
  workbench: {
    previous: '0.4.0', version: '0.4.1', variable: 'codex_host_workbench_capture',
    description: 'Let Codex render and capture Workbench pages outside its sandbox.',
    question: 'Let Codex render and capture Workbench pages outside its sandbox?',
    copies: [
      ['cli-workbench', 'cli-workbench-codex-host-page',
        {executable: workbenchLaunchers, arguments: {kind: 'prefix', values: ['page', {one_of: workbenchCapture}]}},
        [['page', workbenchCapture]]],
      ['cli-workbench', 'cli-workbench-codex-host-image-list',
        {executable: workbenchLaunchers, arguments: {kind: 'prefix', values: ['image', 'list']}}, [['image', 'list']]],
    ],
  },
  testrun: {
    previous: '0.2.18', version: '0.2.19', variable: 'codex_host_testrun_browser',
    description: 'Let Codex start, stop and observe Testrun browsers outside its sandbox.',
    question: 'Let Codex start, stop and observe Testrun browsers outside its sandbox?',
    copies: [
      ['cli-testrun', 'cli-testrun-codex-host-browser',
        {executable: testrunLaunchers, arguments: {kind: 'prefix', values: ['browser', {one_of: testrunBrowser}]}},
        [['browser', testrunBrowser]]],
      ['cli-testrun', 'cli-testrun-codex-host-observe',
        {executable: testrunLaunchers, arguments: {kind: 'prefix', values: ['observe']}}, [['observe']]],
    ],
  },
  hub: {
    previous: '0.1.24', version: '0.1.25', variable: 'codex_host_hub_inspection',
    description: 'Let Codex inspect Hub workspaces and tasks outside its sandbox.',
    question: 'Let Codex inspect Hub workspaces and tasks outside its sandbox?',
    copies: [
      ['workspace-list', 'workspace-list-codex-host', {values: ['workspace', 'list']}, [['workspace', 'list']]],
      ['workspace-show', 'workspace-show-codex-host', {values: [{one_of: ['workspace', 'task']}, 'show']}, [[['workspace', 'task'], 'show']]],
      ['task-history', 'task-history-codex-host', {}, [['task', 'history']]],
      ['task-step-list', 'task-step-list-codex-host', {}, [['task', 'step', ['list', 'next']]]],
    ],
  },
  gate: {
    previous: '0.2.17', version: '0.2.18', variable: 'codex_host_gate_status',
    description: 'Let Codex read Gate repository status and diffs outside its sandbox.',
    question: 'Let Codex read Gate repository status and diffs outside its sandbox?',
    copies: [
      ['status', 'status-codex-host', {}, [['status']]],
      ['diff', 'diff-codex-host', {}, [['diff']]],
    ],
  },
};

export const previousOf = name => packDirectory(name, packs[name].previous);
export const destinationOf = name => packDirectory(name, packs[name].version);
export const copyIds = name => packs[name].copies.map(([, id]) => id);
export const whenOf = name => [{var: packs[name].variable, equals: enabled}];

export function variableOf(name) {
  const {description, question} = packs[name];
  return {type: 'choice', values: [enabled], description, setup: {question, unset: 'Keep Codex sandbox approval'}};
}

// The rule's executables as one prefix position.
const executablesOf = rule => {
  const {executable} = rule.conditions;
  if (typeof executable === 'string') return [executable];
  if (!executable.one_of) throw Error(`${rule.id}: the executable is not literal`);
  return executable.one_of;
};

export async function codexHostPack(name) {
  const {version, copies} = packs[name];
  const previousPack = JSON.parse(await readFile(new URL('pack.yml', previousOf(name))));
  const rules = structuredClone(previousPack.rules);
  for (const [source, id, changes, words] of copies) {
    const rule = structuredClone(rules.find(entry => entry.id === source));
    if (!rule) throw Error(`missing rule ${source}`);
    if (rule.when || rule.agents) throw Error(`${source} changed`);
    const conditions = rule.conditions;
    if (changes.executable) conditions.executable = {one_of: changes.executable};
    if (changes.arguments) conditions.arguments = changes.arguments;
    if (changes.values) conditions.arguments.values = changes.values;
    const executables = executablesOf(rule);
    rules.push({...rule, id, when: whenOf(name), agents: {codex: {prefixes: words.map(list => [executables, ...list])}}});
  }
  // Rebuild in the previous key order, with variables before the rules.
  const pack = {};
  for (const [key, value] of Object.entries(previousPack)) {
    if (key === 'rules' && !previousPack.variables) pack.variables = {};
    pack[key] = value;
  }
  pack.version = version;
  pack.engines = {shield: engine};
  pack.capabilities = [...previousPack.capabilities, ...['agent-outputs-v1', 'variables-v1']
    .filter(capability => !previousPack.capabilities.includes(capability))];
  pack.variables = {...previousPack.variables, [packs[name].variable]: variableOf(name)};
  pack.rules = rules;
  return pack;
}

// The copies join the inventory of every executable whose source rule they copy.
export async function codexHostInventory(name) {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previousOf(name))));
  for (const command of inventory.commands)
    command.rule_ids.push(...packs[name].copies.filter(([source]) => command.rule_ids.includes(source)).map(([, id]) => id));
  return inventory;
}

export async function casesFile(name) {
  return `cases-${(await caseFileNames(previousOf(name))).length + 1}.json`;
}

const commands = {
  workbench: `- \`workbench page screenshot\`, \`sheet\`, \`snapshot\`, \`console\`, \`check\`,
  \`inspect\` and \`compare\`, which render a page in Workbench's private browser
  and capture or read it.
- \`workbench image list\`, which renders a page and lists its images.`,
  testrun: `- \`testrun browser connect\`, \`disconnect\` and \`cancel\`, which start and stop
  Testrun's isolated browser.
- \`testrun browser status\`, \`list\` and \`doctor\`, and \`testrun observe\`, which read
  the browser's and device's state.`,
  hub: `- \`hub workspace list\` and \`hub workspace show\`.
- \`hub task show\`, \`hub task history\` and \`hub task step list\`/\`next\`.`,
  gate: `- \`gate status\` and \`gate diff\`.`,
};

const launchers = {
  workbench: `\`workbench\`, \`workbench.cmd\`, \`workbench.exe\`, \`/usr/bin/workbench\`,
\`/usr/local/bin/workbench\`, \`/opt/homebrew/bin/workbench\` and the per-user
\`~/.local/bin/workbench\`. Shield also writes the account's absolute spelling of
\`~/.local/bin/workbench\`. The VS Code extension's versioned launcher and the
Windows per-user \`workbench.cmd\` path can't be written as a literal prefix, so
Codex still asks for host access for them.`,
  testrun: `\`testrun\`, \`testrun.exe\`, \`/usr/bin/testrun\`, \`/usr/local/bin/testrun\`,
\`/opt/homebrew/bin/testrun\` and the per-user \`~/.local/bin/testrun\`. Shield also
writes the account's absolute spelling of \`~/.local/bin/testrun\`. The Windows
per-user path and the \`windows_executable\` setting can't be written as a literal
prefix, so Codex still asks for host access for them.`,
  hub: `\`hub\`, \`hub.exe\`, \`/usr/bin/hub\`, \`/usr/local/bin/hub\`, \`/opt/homebrew/bin/hub\`
and the per-user \`~/.local/bin/hub\`. Shield also writes the account's absolute
spelling of \`~/.local/bin/hub\`.`,
  gate: `\`gate\`, \`/usr/bin/gate\`, \`/usr/local/bin/gate\`, \`/opt/homebrew/bin/gate\` and
the per-user \`~/.local/bin/gate\`. Shield also writes the account's absolute
spelling of \`~/.local/bin/gate\`.`,
};

const boundaries = {
  workbench: `Workbench's path, runtime-override and agent-setup checks still apply: for
example \`workbench page screenshot pages/jobs.html --project /outside/site\` asks,
and Codex refuses it under the prefix. \`page start\`, \`page interact\`,
\`image edit\`, \`mcp setup\` and every other command export no prefix.`,
  testrun: `Testrun's host-file checks still apply: for example \`testrun browser connect
--microphone-fixture=/outside/acme.wav\` asks, and Codex refuses it under the
prefix. \`browser send\`, \`browser fixture-register\`, \`act\`, builds,
installation, setup and every other command export no prefix.`,
  hub: `Hub's working-folder and path checks still apply. Workspace creation,
preparation and removal, task changes, processes, agents, setup and every other
command export no prefix.`,
  gate: `Gate's project-folder checks still apply: for example \`gate status --project
/outside/repo\` asks, and Codex refuses it under the prefix. Commits, pushes,
fetches, switches, sessions, setup and every other command export no prefix.`,
};

const titles = {workbench: 'Workbench', testrun: 'Testrun', hub: 'Hub', gate: 'Gate'};

export function guide(name) {
  const {version, previous, variable} = packs[name];
  return `# canonic/${name} ${version}

Requires Shield \`${engine}\`.

Codex's sandbox can stop a ${titles[name]} command from reaching ${titles[name]}'s manager or
state outside the project after Shield allowed it, so Codex asks again for host
access. This release adds the \`${variable}\` setting. With it,
Shield publishes Codex prefixes so Codex runs these commands outside its sandbox
without asking:

${commands[name]}

The prefixes cover these executable spellings:
${launchers[name]}

Enable the setting for the project:

\`\`\`sh
shield pack configure canonic/${name} --set ${variable}=enabled
\`\`\`

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes. Without the setting nothing changes.

Shield still decides each full command, and no decision changes.
${boundaries[name]}

In Codex, a command a prefix covers can't be asked about: Shield refuses it
instead, and the agent can request a one-time approval. A prefix matches the
command's first words, so a leading option such as \`--json\` before the command
word falls outside it.

See [${previous}](../${previous}/README.md) for other decisions.

Generate with \`node scripts/build-codex-host-access.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/codex-host-access.test.mjs\`.
`;
}

export async function build(name) {
  const previous = previousOf(name);
  const destination = destinationOf(name);
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const file of ['LICENSE', ...retained]) await copyFile(new URL(file, previous), new URL(file, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await codexHostPack(name)) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await codexHostInventory(name), null, 2) + '\n');
  await writeFile(new URL(await casesFile(name), destination), JSON.stringify(codexHostCases(name), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide(name));
}

if (isMain(import.meta.url)) {
  const name = process.argv[2];
  if (name && !Object.hasOwn(packs, name)) throw Error(`No Codex host-access recipe for ${name}`);
  for (const pack of name ? [name] : Object.keys(packs)) await build(pack);
}
