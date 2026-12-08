import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {addCodexExecutablePrefixes, executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

export const previous = new URL('../../../packs/canonic/workbench/0.4.1/', import.meta.url);
export const version = '0.4.2';
export const directory = new URL(`../../../packs/canonic/workbench/${version}/`, import.meta.url);

export async function workbenchClaudeMcpPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Shield 0.79.0 is the first release with claude-mcp-permissions-v1.
  pack.engines.shield = '>=0.79.0, <1.0.0';
  pack.capabilities.push('claude-mcp-permissions-v1');
  pack.mcp_integrations.workbench.agents = {claude: {permissions: {image_edit: 'allow'}}};
  return addCodexExecutablePrefixes(pack, ['workbench']);
}

export const guide = `# canonic/workbench ${version}

Requires Shield \`>=0.79.0, <1.0.0\`, the first release with
\`claude-mcp-permissions-v1\`.

Shield publishes an exact Claude Code Allow permission for \`image_edit\` on
the matched Workbench MCP server. In a Shield-enrolled Claude session, Shield
still checks the source file, mask files and output destination against the
project's approved paths. Use absolute paths in image requests.

${executablePrefixGuide(['workbench'])}

See [0.4.1](../0.4.1/README.md) for additional Codex settings and
[0.4.0](../0.4.0/README.md) for Workbench commands, tools and path rules.

Regenerate with \`node scripts/build-workbench-claude-mcp.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-claude-mcp.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await workbenchClaudeMcpPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
