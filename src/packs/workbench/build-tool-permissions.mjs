import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {tools} from './policy.mjs';

export const previous = new URL('../../../packs/canonic/workbench/0.4.2/', import.meta.url);
export const version = '0.4.3';
export const directory = new URL(`../../../packs/canonic/workbench/${version}/`, import.meta.url);
// Workbench 0.26 adds page_resolve, which returns a live page URL for an
// external browser. The 0.4.0 fallback rule already allows it; listing it here
// keeps the published 0.4.0 inventory unchanged.
export const toolNames = [...Object.keys(tools), 'page_resolve'].sort();

export async function workbenchToolPermissionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Shield 0.81.0 is the first release with mcp-tool-permissions-v1.
  pack.engines.shield = '>=0.81.0, <1.0.0';
  pack.capabilities = pack.capabilities.map(name =>
    name === 'claude-mcp-permissions-v1' ? 'mcp-tool-permissions-v1' : name).sort();
  // Every Workbench tool is a native Allow, so the agent never prompts and
  // Shield's per-call policy decides, including the image path checks.
  const integration = pack.mcp_integrations.workbench;
  delete integration.agents;
  integration.permissions = Object.fromEntries(toolNames.map(tool => [tool, 'allow']));
  return pack;
}

export const guide = `# canonic/workbench ${version}

Requires Shield \`>=0.81.0, <1.0.0\`, the first release with
\`mcp-tool-permissions-v1\`.

Shield publishes an exact Allow permission for every Workbench MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Workbench
tools; Shield's policy decides each call. Shield still checks
\`image_inspect\` and \`image_edit\` file, mask and output paths against the
project's approved paths. Use absolute paths in image requests.

A call outside the approved paths still needs approval: Claude Code asks, and
Codex is refused with a one-time \`request_approve\` route. The native Allow
removes only the host's own prompt, not Shield's decision.

Updating from 0.4.2 adds Allow permissions for 21 more tools, including
Workbench 0.26's \`page_resolve\`, and extends them all to Codex; the pack
review lists each one.

${executablePrefixGuide(['workbench'])}

See [0.4.1](../0.4.1/README.md) for additional Codex settings and
[0.4.0](../0.4.0/README.md) for Workbench commands, tools and path rules.

Regenerate with \`node scripts/build-workbench-tool-permissions.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-tool-permissions.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await workbenchToolPermissionsPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
