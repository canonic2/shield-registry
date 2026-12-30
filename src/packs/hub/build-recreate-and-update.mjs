// Name the commands Hub 0.95.0 and 0.97.0 added, which 0.3.0 asked about as
// unlisted. `hub process recreate` and the `process_recreate` MCP tool are
// Allow like `process restart`. Unlike a restart, a recreation always builds the
// container from the configuration, so an explicit file gets the check of
// `process run`. `hub hook approve` and `hub update` keep asking.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {recreateAndUpdateCases} from './recreate-and-update-cases.mjs';

export const previous = packDirectory('hub', '0.3.0');
export const version = '0.3.1';
export const directory = packDirectory('hub', version);

export const tool = 'process_recreate';
export const changedRules = ['process-restart', 'mcp-init', 'mcp-unlisted'];
export const addedRules = ['process-recreate-help', 'process-recreate-help-short', 'hook-approve', 'hook-approve-help',
  'hook-approve-help-short', 'help-path-hook', 'help-path-hook-short', 'update', 'update-check', 'update-help', 'update-help-short'];
export const addedGates = ['cli-process-recreate-config', 'mcp-process_recreate-config'];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const {rules, preconditions} = pack;

  const restart = findEntry(rules, 'process-restart');
  restart.conditions.arguments.values[1].one_of.push('recreate');
  findEntry(rules, 'mcp-init').conditions.tool.one_of.push(tool);
  findEntry(rules, 'mcp-unlisted').conditions.tool.not.one_of.push(tool);
  const {hub} = pack.mcp_integrations;
  hub.permissions = Object.fromEntries([...Object.entries(hub.permissions), [tool, 'allow']]
    .sort(([a], [b]) => a < b ? -1 : 1));

  const cli = structuredClone(findEntry(preconditions, 'cli-process-run-config'));
  cli.id = 'cli-process-recreate-config';
  cli.conditions.arguments.prefix[1] = 'recreate';
  cli.requires_any[0].argument_paths.grammar.prefix[1] = 'recreate';
  const mcp = structuredClone(findEntry(preconditions, 'mcp-process_run-config'));
  mcp.id = 'mcp-process_recreate-config';
  mcp.conditions.tool = tool;
  for (const gate of [cli, mcp]) gate.reason = 'Hub builds the new container from the selected configuration.';
  preconditions.push(cli, mcp);

  const {domain, executable, arguments: {leading}} = restart.conditions;
  const {reason: helpReason} = findEntry(rules, 'process-restart-help');
  const help = (id, words) => [['', '--help'], ['-short', '-h']].map(([suffix, flag]) => ({
    id: `${id}${suffix}`, decision: 'allow', reason: helpReason,
    conditions: {domain, executable, arguments: {kind: 'exact', values: [...words, flag]}},
  }));
  const update = {kind: 'options', leading, prefix: ['update'], flags: ['--json', '--check', '--help', '-h'], values: leading.values};
  rules.push(
    ...help('process-recreate-help', ['process', 'recreate']),
    {id: 'hook-approve', decision: 'ask', reason: 'Approve the commands Hub runs on the host when it prepares a checkout.',
      conditions: {domain, executable, arguments: {kind: 'prefix', leading, values: ['hook', 'approve']}}},
    ...help('hook-approve-help', ['hook', 'approve']),
    ...help('help-path-hook', ['hook']),
    {id: 'update', decision: 'ask', reason: 'Download and replace the installed Hub executable. Use --check to look for an update without installing it.',
      conditions: {domain, executable, arguments: {...update, operands: true, unknown_options: 'skip', forbid: ['--check', '--help', '-h']}}},
    {id: 'update-check', decision: 'allow', reason: 'Look for a Hub update without installing it.',
      conditions: {domain, executable, arguments: {...update, flags: ['--json', '--check'], operands: false, require_any: ['--check']}}},
    ...help('update-help', ['update']),
  );
  return pack;
}

/** The command index with the new CLI rules. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

/** The retained fixtures, then the new cases. */
export const caseFiles = async () => [...await caseDocuments(previous), recreateAndUpdateCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/hub ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Covers the commands Hub 0.95.0 and 0.97.0
added.

| Request | 0.3.0 | ${version} |
| --- | --- | --- |
| \`hub process recreate\` and the \`process_recreate\` MCP tool | Ask | Allow |
| \`hub update --check\` | Ask | Allow |
| \`hub update\` | Ask | Ask, with its own reason |
| \`hub hook approve\` | Ask | Ask, with its own reason |
| Help for these commands | Ask | Allow |

Recreating replaces one container of a running Compose group and leaves the
other containers and named volumes alone, so it is allowed like
\`hub process restart\`. The new container is built from the project's
configuration. A file named with \`--config\`, or \`config\` over MCP, must be in an
approved read folder and away from protected files, as for \`hub process run\`.
Otherwise the request asks.

\`hub update\` replaces the installed executable. \`hub hook approve\` approves
commands that Hub then runs on the host for new checkouts, so a person should
decide.

${executablePrefixGuide(['hub', 'hub.exe'])}

Everything else carries forward from [0.3.0](../0.3.0/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-recreate-and-update.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
