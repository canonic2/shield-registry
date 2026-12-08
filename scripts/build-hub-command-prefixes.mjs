import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {packDirectory} from './build-selector-compaction.mjs';
import {caseFileNames} from './fixture-files.mjs';
import {compatibleCommands, groupHelpCommands, namedCommands, privateCommands, publicCommands} from './hub-command-inventory.mjs';
import {prefixCases, setting} from './hub-command-prefix-cases.mjs';

export const version = '0.1.26';
export const previous = packDirectory('hub', '0.1.25');
export const destination = packDirectory('hub', version);

function batchExecRules(pack) {
  const exec = pack.rules.find(rule => rule.id === 'process-exec');
  const grammar = {
    kind: 'options', prefix: ['process', 'exec'], leading: exec.conditions.arguments.leading,
    flags: ['--all-workspaces', '--dry-run', '--json'],
    values: ['--project', '--config', '--agent-config', '--jobs', '--timeout-ms',
      '--workspace', '-w', '--execution', '--target', '--service', '--request-id'],
    operands: true, unknown_options: 'skip',
  };
  const config = pack.preconditions.find(rule => rule.id === 'cli-process-run-config');
  const protectedRead = config.requires_any[0].argument_paths.options['--config'];
  const conditions = {domain: 'argv', executable: exec.conditions.executable};
  return [
    {
      id: 'process-exec-all-workspaces-preview',
      conditions: {...conditions, arguments: {...grammar, require_all: ['--all-workspaces', '--dry-run']}},
      requirements: {cwd: {within: {root: 'read'}}, argument_paths: {grammar, options: {'--project': protectedRead}}},
      // Strict keeps process-exec's Ask, which ranks with this rule.
      decision: {loose: 'allow', recommended: 'allow', strict: 'ask'},
      on_unmet: {decision: 'ask', message: 'Select a Hub project inside approved read roots, away from protected folders.'},
      reason: 'List registered workspaces and checkout availability without running the command.',
    },
    {
      id: 'process-exec-all-workspaces',
      conditions: {...conditions, arguments: {...grammar, require_all: ['--all-workspaces'], forbid: ['--dry-run']}},
      decision: {loose: 'ask', recommended: 'ask', strict: 'ask'},
      reason: 'Run the supplied program in every registered workspace of the selected project.',
    },
  ];
}

function helpRules(pack) {
  const when = [{var: setting, equals: 'enabled'}];
  const project = (rule, id, words, args = rule.conditions.arguments) => ({
    ...rule,
    id,
    conditions: {...rule.conditions, arguments: args},
    when,
    agents: {codex: {prefixes: [[rule.conditions.executable.one_of, ...words]]}},
  });
  // Narrow the existing help allowance. It still requires a help flag and
  // accepts only help operands and flags, leaving operation decisions intact.
  const help = pack.rules.find(rule => rule.id === 'help-path');
  const grammar = help.conditions.arguments;
  const commandHelp = [...namedCommands, ...compatibleCommands, ...groupHelpCommands].map(words =>
    project(help, `codex-host-${words.join('-')}`, words, {...grammar, prefix: words}));
  const standalone = ['help-topic', 'help', 'help-short', 'version', 'version-short'].map(id => {
    const rule = pack.rules.find(entry => entry.id === id);
    return project(rule, `codex-host-standalone-${id}`, rule.conditions.arguments.values);
  });
  return [...commandHelp, ...standalone];
}

export async function buildHubCommandPrefixes(output = destination) {
  const [pack, inventory, retained] = await Promise.all([
    readFile(new URL('pack.yml', previous)).then(JSON.parse),
    readFile(new URL('commands.json', previous)).then(JSON.parse),
    caseFileNames(previous),
  ]);
  const rules = [...batchExecRules(pack), ...helpRules(pack)];
  pack.version = version;
  pack.variables[setting] = {
    type: 'choice', values: ['enabled'],
    description: 'Let Codex run named Hub CLI commands outside its sandbox after Shield checks each invocation.',
    setup: {
      question: 'Let Codex use Shield as the approval authority for named Hub CLI commands outside its sandbox?',
      unset: 'Keep Codex sandbox approval',
    },
  };
  pack.rules.push(...rules);
  for (const command of inventory.commands) command.rule_ids.push(...rules.map(rule => rule.id));

  await mkdir(output, {recursive: true});
  await Promise.all([
    ...['LICENSE', ...retained].map(name => copyFile(new URL(name, previous), new URL(name, output))),
    writeFile(new URL('pack.yml', output), JSON.stringify(pack) + '\n'),
    writeFile(new URL('commands.json', output), JSON.stringify(inventory, null, 2) + '\n'),
    writeFile(new URL(`cases-${retained.length + 1}.json`, output), JSON.stringify(prefixCases, null, 2) + '\n'),
    writeFile(new URL('README.md', output), guide),
  ]);
}

const inventory = Object.entries(publicCommands).map(([name, commands]) =>
  `| \`${name}\` | ${commands.length ? commands.map(command => `\`${command}\``).join(', ') : 'Standalone command'} |`).join('\n');

export const guide = `# canonic/hub ${version}

The opt-in \`codex_host_hub_commands\` setting lets Codex call named Hub CLI
commands outside its sandbox in all profiles. Shield evaluates each whole
invocation and applies the active profile's Allow, Ask or Deny. A covered Ask
stops before Hub runs and follows Shield's exact-request review. Hub's own
confirmations still apply. The existing inspection setting remains available.

\`\`\`sh
shield pack configure canonic/hub --set codex_host_hub_commands=enabled
\`\`\`

Restart Codex after Shield publishes the rules. Use the command words immediately
after the executable. Leading project, config and JSON options, workspace-shell
shortcuts, private worker commands and future subcommands keep the normal host
path. MCP calls use the native MCP approval hook. See the
[0.1.25 guide](../0.1.25/README.md) for supported executable spellings.

## Hub 0.81.0

\`hub process exec --all-workspaces --dry-run -- PROGRAM\` lists the selected
project's workspaces without running the program. Loose and Recommended allow
the preview within approved read roots, and Strict asks, as it does for other
\`hub process exec\` forms. Running the program across every workspace
requires approval in all profiles. Options after \`--\` belong to the child
program. Single-workspace execution keeps its existing decisions.

Hub 0.81.0 is the first verified version that exposes \`agent_run\` and omits
\`agent_run_relay\`. Use \`agent_run\` on Hub 0.81.0 and reconnect the client.
The earlier name keeps its permissions and fixtures. Removal is deferred until
the first published omission is verified and followed by three feature releases.

## Public command inventory

| Hub command | Subcommands |
| --- | --- |
${inventory}

The prefix set also covers \`hub help\`, subcommand help, \`--help\`, \`-h\`, \`--version\`,
\`-V\`, the \`secrets approve\` alias and the retained \`process shell\` form.

These private helpers keep their existing host path.

${privateCommands.map(command => `- \`${command}\``).join('\n')}

Generate with \`node scripts/build-hub-command-prefixes.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub scripts/hub-command-prefixes.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await buildHubCommandPrefixes();
