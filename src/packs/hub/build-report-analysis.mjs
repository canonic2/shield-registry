// Cover the report analysis Hub 0.90.0 added: `hub report summary`, `compare`,
// `benchmark` and `export`, and the `report_summary`, `report_compare` and
// `report_benchmark` MCP tools. 0.2.0 asked about all of them as unlisted.
// They read the project's saved reports, like `report list`. The CLI also
// reads `--baseline` and writes `--save-baseline` and `--output`, so those
// paths join the check on the project and configuration paths.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {reportAnalysisCases} from './report-analysis-cases.mjs';

export const previous = packDirectory('hub', '0.2.0');
export const version = '0.2.1';
export const directory = packDirectory('hub', version);

export const commands = ['summary', 'compare', 'benchmark', 'export'];
export const tools = ['report_summary', 'report_compare', 'report_benchmark'];
export const readPaths = ['--baseline'];
export const writePaths = ['--save-baseline', '--output', '-o'];

// `report export` was this fixture's example of an unlisted command.
export const replacedCases = ['cli-report-path-unsupported-command-recommended'];

const find = (entries, id) => {
  const entry = entries.find(candidate => candidate.id === id);
  if (!entry) throw Error(`hub ${previous} has no ${id}`);
  return entry;
};

export async function reportAnalysisPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;

  const read = find(pack.rules, 'report-read');
  read.conditions.arguments.values[1].one_of.push(...commands);
  read.reason = 'Read, analyze or export saved foreground agent reports.';

  const paths = find(pack.preconditions, 'cli-report-project-paths');
  paths.conditions.arguments.values[1].one_of.push(...commands);
  const [{argument_paths: {grammar, options}}] = paths.requires_any;
  grammar.prefix[1].one_of.push(...commands);
  grammar.values.push(...readPaths, ...writePaths);
  for (const option of readPaths) options[option] = structuredClone(options['--project']);
  for (const option of writePaths) {
    options[option] = structuredClone(options['--project']);
    options[option].path.within = {root: 'write'};
  }
  paths.on_unmet.message = 'Select a project, configuration and baseline in approved read folders, and an output file in an approved write folder.';

  find(pack.preconditions, 'mcp-report-project').conditions.tool.one_of.push(...tools);
  find(pack.rules, 'mcp-report_list').conditions.tool.one_of.push(...tools);
  find(pack.rules, 'mcp-unlisted').conditions.tool.not.one_of.push(...tools);
  const {hub} = pack.mcp_integrations;
  hub.permissions = Object.fromEntries([...Object.entries(hub.permissions), ...tools.map(tool => [tool, 'allow'])]
    .sort(([a], [b]) => a < b ? -1 : 1));
  return pack;
}

/** The retained fixtures without the replaced row, then the analysis cases. */
export async function caseFiles() {
  const seen = new Set();
  const documents = (await caseDocuments(previous)).map(document => ({...document, cases: document.cases.filter(row => {
    if (!replacedCases.includes(row.name)) return true;
    seen.add(row.name);
    return false;
  })}));
  const missing = replacedCases.filter(name => !seen.has(name));
  if (missing.length) throw Error(`hub ${previous} has no fixture rows ${missing.join(', ')}`);
  return [...documents, reportAnalysisCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/hub ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Hub 0.90.0, which added
commands that summarize, compare, benchmark and export run reports.

| Request | 0.2.0 | 0.2.1 |
| --- | --- | --- |
| \`hub report summary\`, \`compare\`, \`benchmark\` and \`export\` | Ask | Allow |
| The \`report_summary\`, \`report_compare\` and \`report_benchmark\` MCP tools | Ask | Allow |
| \`--baseline\` with a file outside approved read folders, or in credentials or agent settings | Ask | Ask |
| \`--save-baseline\`, \`--output\` or \`-o\` with a file outside approved write folders, or in credentials or agent settings | Ask | Ask |
| Any of these with a project or configuration path outside approved read folders | Ask | Ask |

\`--output\` and \`--save-baseline\` replace the file they name. The MCP tools
read and write no files of their own. Exports leave out prompts, responses and
native session IDs.

Hub 0.90.0 also deletes a removed workspace's record by default. Its own
confirmation still covers that removal, and \`--confirm\`, \`--discard-changes\`
and \`--forget\` keep their reviews; \`--keep record\` needs none.

${executablePrefixGuide(['hub', 'hub.exe'])}

Everything else carries forward from [0.2.0](../0.2.0/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-report-analysis.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await reportAnalysisPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
