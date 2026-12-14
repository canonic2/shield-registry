// Check which project the run-report commands select. 0.1.28 allowed `hub
// report` and the report MCP tools without looking at the project or
// configuration paths, so they also read, and with `--yes` deleted, reports of
// projects outside the approved folders. Give them the check `hub trace` has.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {tracePreconditionId} from './build-agent-traces.mjs';
import {reportTools} from './build-tool-permissions.mjs';
import {reportPathCases} from './report-path-cases.mjs';
import {completeExecutablePrefixes} from '../shared/executable-prefix-coverage.mjs';

export const previous = packDirectory('hub', '0.1.29');
export const version = '0.1.30';
export const directory = packDirectory('hub', version);
export const reportPreconditionIds = ['cli-report-project-paths', 'mcp-report-project'];

export async function hubReportPathsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const cli = structuredClone(pack.preconditions.find(entry => entry.id === tracePreconditionId));
  const words = ['report', {one_of: ['list', 'show', 'delete', 'prune']}];
  cli.id = 'cli-report-project-paths';
  cli.conditions.arguments.values = words;
  const [{argument_paths: paths}] = cli.requires_any;
  paths.grammar.prefix = words;
  paths.grammar.flags = ['--json', '--yes'];
  // Undeclared, the `--agent` filter counts as a shortened `--agent-config`
  // and its agent name is checked as a path.
  paths.grammar.values.push('--agent');
  const mcp = {
    id: 'mcp-report-project',
    // `.` is the server's own project, the same as leaving the field out.
    conditions: {domain: 'mcp', server: 'hub', tool: {one_of: reportTools},
      fields: {'/project': {text: {not: {one_of: ['', '.']}}}}},
    requires_any: [{field_paths: {'/project': {absolute: true, path: structuredClone(paths.options['--project'].path)}}}],
    on_unmet: {decision: 'ask', message: 'Select the absolute path of a project in an approved read folder.'},
  };
  pack.preconditions.push(cli, mcp);
  return completeExecutablePrefixes(pack, JSON.parse(await readFile(new URL('commands.json', previous))));
}

export const guide = `# canonic/hub ${version}

Requires Shield \`>=0.82.0, <1.0.0\`. Reviewed against Hub 0.84.0.

Run-report commands now check the project they select. Earlier releases
allowed them for any project path.

| Request | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`hub report list\` with any filter or page, \`hub report show ID\`, and the \`report_list\` and \`report_show\` MCP tools | Allow | Allow | Allow |
| \`hub report delete ID\` and \`hub report prune\` previews | Allow | Allow | Allow |
| The same two commands with \`--yes\`, which permanently delete saved reports | Allow | Allow | Ask |
| Any of these with a project or configuration path outside approved read folders, or in credentials or agent settings | Ask | Ask | Ask |
| Other \`hub report\` commands | Allow | Ask | Ask |

The CLI check covers \`--project\`, \`--config\` and \`--agent-config\`. For MCP,
omit \`project\` or pass \`.\` to use the server's own project; any other relative
path asks, because Hub resolves it from its own folder. Hub's MCP server has no
tool that deletes reports.

${executablePrefixGuide(['hub', 'hub.exe'])}

Other decisions follow [0.1.29](../0.1.29/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-report-paths.test.mjs tests/packs/hub/hub-lint.test.mjs\`.
`;

export const reportPathCaseFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL(await reportPathCaseFile(), directory), JSON.stringify(reportPathCases, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await hubReportPathsPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
