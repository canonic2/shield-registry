// Give every Testrun MCP tool a native Allow, so agents leave each call to
// Shield's policy, which keeps its Asks for program targets, suites, snapshot
// acceptance and host files.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

export const previous = packDirectory('testrun', '0.2.20');
export const version = '0.2.21';
export const directory = packDirectory('testrun', version);

// The `mcp-unlisted` rule excludes every tool the pack decides by name,
// including the retained `testrun_docs_*` aliases; together they are the
// pack's MCP tool inventory. No Testrun MCP rule denies a whole tool in any
// profile, so each one is a native Allow.
export const toolNames = pack =>
  [...pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of].sort();

export async function testrunToolPermissionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Shield 0.81.0 adds mcp-tool-permissions-v1, but only 0.82.0 admits more
  // than 64 tools per integration.
  pack.engines.shield = '>=0.82.0, <1.0.0';
  pack.capabilities = [...pack.capabilities, 'mcp-tool-permissions-v1'].sort();
  pack.mcp_integrations.testrun.permissions = Object.fromEntries(toolNames(pack).map(tool => [tool, 'allow']));
  return pack;
}

export const guide = `# canonic/testrun ${version}

Requires Shield \`>=0.82.0, <1.0.0\`, the first release that admits more
than 64 \`mcp-tool-permissions-v1\` tools per integration.

Shield publishes an exact Allow permission for every Testrun MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Testrun
tools; Shield's policy decides each call. Shield still asks before opening
command, terminal or MCP targets or sending them input, running goal files,
accepting snapshots or saving a goal, and applies the earlier releases' build,
browser and host-file decisions for each profile.

Claude Code shows those Asks as its own prompt. Codex refuses them with a
one-time \`request_approve\` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

The permissions cover the 78 tools of Testrun 0.22 and the retained
\`testrun_docs_list\`, \`testrun_docs_read\` and \`testrun_docs_search\`
aliases. A tool a later Testrun adds keeps the agent's own prompt until a pack
update reviews it. Updating from 0.2.20 adds these 81 Allow permissions; the
pack review lists each one.

${executablePrefixGuide(['testrun'])}

See [0.2.20](../0.2.20/README.md) for program targets, suites and snapshots,
and earlier guides for device and browser policy.

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/testrun-tool-permissions.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await testrunToolPermissionsPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
