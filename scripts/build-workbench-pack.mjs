import {mkdir, writeFile, copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {version, shieldEngine, imageFileTools, tools, workbenchPack} from './workbench-policy.mjs';
import {workbenchCases} from './workbench-cases.mjs';

export const directory = new URL(`../packs/canonic/workbench/${version}/`, import.meta.url);
export function guide() {
  const entries = Object.entries(tools);
  const rows = entries.map(([name, reason]) => {
    const decision = imageFileTools.includes(name)
      ? 'Allow for approved paths, otherwise Ask (all profiles)'
      : 'Allow / Allow / Allow';
    return `| \`${name}\` | ${reason} | ${decision} |`;
  }).join('\n');
  return `# Workbench permission pack

Pack \`canonic/workbench@${version}\`. Requires Shield \`${shieldEngine}\` with CLI argument and MCP field path checks.

Workbench CLI commands and tools on a verified Workbench MCP connection are
**Allow** in Loose, Recommended and Strict. The pack checks caller-named inputs
and outputs against Shield’s approved folders. Unlisted commands and tools are
also **Allow** on the recognized launcher or verified connection.

## Command line

The recognized launchers are the same as for MCP. Routine commands include
\`workbench --version\`, \`start\`, \`init\`, \`list\`, \`check\`, \`build\`, the
canvas, page and image commands, bundled docs, manager operations and
\`mcp serve\`. CLI paths resolve from the working directory. Use approved
read roots for explicit project inputs, manifests and image files. Use approved
write roots for project initialization, builds, served folders and explicit
output or capture storage paths.

\`mcp setup --dry-run\` is **Allow**. Changes to agent registrations, hooks
and tool permissions require review. Alternate product and executable paths,
test-only manager build identity overrides (\`--build-version\`),
requests piped to the internal \`host\` and \`index\` commands, and image
recipes supplied through \`@FILE\` or inline masks also require review.
Use \`image_edit\` over MCP to have Shield check explicit mask paths.

## MCP tools

The ${entries.length} currently reviewed tools are listed below.

| MCP tool | Operation | Loose / Recommended / Strict |
| --- | --- | --- |
${rows}

Use absolute paths for \`image_inspect.file\` and \`image_edit.file\`, every
mask’s \`file\`, and optional \`image_edit.out\`. Shield checks image inputs
against read roots and output destinations against write roots. Relative
paths require review because Workbench resolves them from the manifest’s
project, which can differ from the Shield project. Workbench writes to the
named destination when given \`out\` and replaces an existing output when
given \`replace: true\`.

## Connection

The pack matches the stdio launch \`workbench mcp serve\` with exactly those
arguments, as \`workbench mcp setup\` writes it. It accepts the PATH command,
standard Unix install paths, the extension’s macOS/Linux
\`~/.local/bin/workbench\` link, its Windows \`workbench.cmd\` launcher
under the user’s \`.local/bin\`, and the bundled binary at the standard
VS Code extension install path. A renamed server can bind to the
\`workbench\` integration. Extra launch arguments such as \`--project\`
or \`--config\`, wrapper commands, arbitrary executable paths and HTTP
connections require a separately reviewed connection. Executable identity
and PATH remain host responsibilities.

## Limits

Rendering and interaction can run project code and trigger the project’s
requests. Workbench validates schemas and owns project trust, page lifetimes,
and resource limits. Other installed policies can make the effective decision
stricter. Native agent approval and hook trust remain separate.

## Evidence and maintenance

Reviewed against Workbench 0.25.0’s CLI, \`workbench mcp serve --check\`, and
native registration and launcher sources. All reviewed MCP names, including the
bundled docs tools, remain available.

The internal \`serve --handoff\` flag is absent from the Workbench 0.25.0 local
build. The space server now asks the editor whether it can receive handoffs.
The editor-facing \`host --handoff\` flag remains. Older \`serve --handoff\`
invocations retain **Ask** in every profile because \`serve\` takes an explicit
product folder. A published first absence and subsequent tool feature releases
are still unverified, so removal of the retained fixture is deferred.

Workbench’s image handlers resolve source, mask and output paths on the host.
Pass absolute paths inside Shield’s approved folders for MCP image requests.

Regenerate with \`node scripts/build-workbench-pack.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench scripts/workbench-pack.test.mjs\`.
The independent cases live in \`scripts/workbench-cases.mjs\`. Tests check
each public CLI operation against Workbench’s help, validate MCP examples
against its catalog, and evaluate the policy by itself and with Baseline.
`;
}

// Command discovery for the argument rules: every argv rule matches each
// Workbench executable name.
export function workbenchCommands(pack = workbenchPack()) {
  const rule_ids = pack.rules.filter(rule => rule.conditions.domain === 'argv').map(rule => rule.id);
  return {schema_version: 1,
    commands: ['workbench', 'workbench.cmd', 'workbench.exe'].map(name => ({name, rule_ids}))};
}

export async function buildWorkbenchPack() {
  await mkdir(directory, {recursive: true});
  const pack = workbenchPack();
  for (const [name, value] of [['pack.yml', pack], ['cases.json', workbenchCases()], ['commands.json', workbenchCommands(pack)]])
    await writeFile(new URL(name, directory), JSON.stringify(value, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide());
  await copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', directory));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await buildWorkbenchPack();
