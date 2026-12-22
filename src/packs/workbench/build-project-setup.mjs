// Workbench 0.5.1 covers Workbench 0.29.0. `workbench setup` can change agent
// registrations like `workbench mcp setup`, `workbench runtime install --file`
// reads an archive from the host, and the `project_setup` MCP tool creates a
// project's missing Workbench files. 0.5.0 allowed the first two without a check
// and left `project_setup` to the host's own prompt.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {projectSetupCases} from './project-setup-cases.mjs';

export const previous = packDirectory('workbench', '0.5.0');
export const version = '0.5.1';
export const directory = packDirectory('workbench', version);

export const tools = {
  page_resolve: 'Resolve a page and its state to the target other tools use.',
  project_setup: 'Create the project’s missing Workbench files, keeping existing ones.',
};
export const addedPreconditions = ['cli-setup-paths', 'cli-setup-agents', 'cli-runtime-archive'];
export const agentOptions = ['--agent', '--select', '--remove', '--tool-permissions', '--reset-tool-permissions'];

const find = (entries, id) => {
  const entry = entries.find(candidate => candidate.id === id);
  if (!entry) throw Error(`workbench ${previous} has no ${id}`);
  return entry;
};

/** A copy of an existing check for another command. */
function retarget(preconditions, id, source, prefix) {
  const check = structuredClone(find(preconditions, source));
  check.id = id;
  check.conditions.arguments.values = prefix;
  const [requirement] = check.requires_any;
  (requirement.arguments ?? requirement.argument_paths.grammar).prefix = prefix;
  return check;
}

function setupChecks(preconditions) {
  const paths = retarget(preconditions, 'cli-setup-paths', 'cli-init-paths', ['setup']);

  const agents = retarget(preconditions, 'cli-setup-agents', 'cli-agent-setup', ['setup']);
  // Without an agent option, setup only prepares the project. `--scope project`
  // is the default and changes no agent by itself.
  const {require_any: _, ...project} = structuredClone(agents.requires_any[0].arguments);
  project.flags.push(...agentOptions.filter(name => !project.values.includes(name)));
  project.values = project.values.map(name => name === '--scope' ? {name, match: 'project'} : name);
  project.forbid = agentOptions;
  agents.requires_any.push({arguments: project});

  const archive = retarget(preconditions, 'cli-runtime-archive', 'cli-image-file', ['runtime', 'install']);
  const [{argument_paths: file}] = archive.requires_any;
  file.grammar.values.push('--file');
  file.options = {'--file': file.operands};
  delete file.operands;
  return [paths, agents, archive];
}

export async function projectSetupPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.preconditions.push(...setupChecks(pack.preconditions));
  const unlisted = find(pack.rules, 'mcp-unlisted');
  unlisted.conditions.tool.not.one_of.push(...Object.keys(tools));
  pack.rules.splice(pack.rules.indexOf(unlisted), 0, ...Object.entries(tools).map(([tool, reason]) => ({
    id: `mcp-${tool}`, conditions: {domain: 'mcp', server: 'workbench', tool}, decision: 'allow', reason})));
  const {workbench} = pack.mcp_integrations;
  workbench.permissions = Object.fromEntries(Object.entries({...workbench.permissions, project_setup: 'allow'})
    .sort(([a], [b]) => a < b ? -1 : 1));
  return pack;
}

/** The retained fixtures, then the setup cases. */
export const caseFiles = async () => [...await caseDocuments(previous), projectSetupCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/workbench ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Workbench 0.29.0.

| Request | 0.5.0 | ${version} |
| --- | --- | --- |
| The \`project_setup\` MCP tool in Claude Code and Codex | Allow, without a native permission | Allow, with a native permission |
| \`workbench setup\` that only prepares the project, or with \`--dry-run\` | Allow | Allow |
| \`workbench setup\` with \`--agent\`, \`--select\`, \`--scope user\`, \`--remove\`, \`--tool-permissions\` or \`--reset-tool-permissions\` | Allow | Ask |
| \`workbench setup\` with \`--project\` or \`--config\` in a folder approved only for reads | Allow | Ask |
| \`workbench runtime install --file\` with an archive outside approved read folders | Allow | Ask |

\`project_setup\` creates only the files a project is missing. It changes no agent
settings and replaces no files. The native permission lets Claude Code and Codex
run it without their own prompt.

\`workbench setup\` with an agent option registers Workbench with that agent and
sets its tool permissions, like \`workbench mcp setup\`, which also asks.
\`workbench runtime install\` without \`--file\` downloads the browser runtime for
the installed version and stays allowed.

${executablePrefixGuide(['workbench', 'workbench.cmd', 'workbench.exe'])}

Everything else carries forward from [0.5.0](../0.5.0/README.md).

Regenerate with \`npm run build:pack -- workbench\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-project-setup.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await projectSetupPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
