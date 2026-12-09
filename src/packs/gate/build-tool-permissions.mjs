// Give every Gate MCP tool a native Allow, so agents leave each call to
// Shield's policy, and a native Deny in the strict profile for the tools that
// profile refuses on every call.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';

export const previous = packDirectory('gate', '0.2.20');
export const version = '0.2.21';
export const directory = packDirectory('gate', version);

// The `mcp-unlisted` rule excludes every tool the pack decides by name,
// including the retained `gate_docs_*` aliases; together they are the pack's
// MCP tool inventory.
export const toolNames = pack =>
  [...pack.rules.find(rule => rule.id === 'mcp-unlisted').conditions.tool.not.one_of].sort();

// Strict denies every rule for these tools, including their `project` and
// `dry_run` forms, and no rule allows or asks about them there. Loose and
// Recommended ask. Every other tool has an Allow or Ask in each profile.
export const strictlyDenied = ['remote_remove', 'remote_rename', 'remote_set_url', 'session_remove'];
const strictDeny = {loose: 'allow', recommended: 'allow', strict: 'deny'};

export async function gateToolPermissionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // Shield 0.81.0 adds mcp-tool-permissions-v1, but only 0.82.0 admits more
  // than 64 tools per integration.
  pack.engines.shield = '>=0.82.0, <1.0.0';
  pack.capabilities = [...pack.capabilities, 'mcp-tool-permissions-v1'].sort();
  pack.mcp_integrations.gate.permissions = Object.fromEntries(toolNames(pack).map(tool =>
    [tool, strictlyDenied.includes(tool) ? {...strictDeny} : 'allow']));
  return pack;
}

export const guide = `# canonic/gate ${version}

Requires Shield \`>=0.82.0, <1.0.0\`, the first release that admits more
than 64 \`mcp-tool-permissions-v1\` tools per integration.

Shield publishes an exact permission for every Gate MCP tool on the matched
server to every agent it supports: Claude Code permission rules and Codex
per-tool approval settings. Each tool is a native Allow, so the agent no longer
prompts for Gate tools and Shield's policy decides each call. Shield still asks,
in each profile where earlier releases asked, before forced adds, amends in
Strict, pushes in Strict, forced pushes to \`main\` or \`master\`, discards,
forced branch removal, remote changes, session removal, applying migrations and
project setup for other agents, and it keeps the approved-path checks for
config reads.

In the Strict profile, \`session_remove\`, \`remote_set_url\`, \`remote_rename\`
and \`remote_remove\` are a native Deny: Shield refuses every call to them
there, so the agent blocks them before the call.

From a Hub-managed linked worktree, Shield 0.75.0 and later verify an explicit
Gate MCP \`project\` that names the worktree's main checkout, so \`rebase\` and a
fast-forward-only \`merge\` there follow \`mcp-rebase\` and \`mcp-merge\` like a
call in that checkout.

Claude Code shows Shield's Asks as its own prompt. Codex refuses them with a
one-time \`request_approve\` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

The permissions cover the 66 tools the pack reviews, including the retained
\`gate_docs_list\`, \`gate_docs_read\` and \`gate_docs_search\` aliases. A tool a
later Gate adds keeps the agent's own prompt until a pack update reviews it.
Updating from 0.2.20 adds these 66 permissions; the pack review lists each one.

${executablePrefixGuide(['gate'])}

See [0.2.19](../0.2.19/README.md) and earlier guides for command and tool
policy.

Regenerate with \`npm run build:pack -- gate\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tool-permissions.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await gateToolPermissionsPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url))
  await build();
