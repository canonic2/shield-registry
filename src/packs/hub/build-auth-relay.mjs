// Decide `hub mcp auth relay`, which Hub 0.87.0 added. Agents without a
// headers helper launch it as a stdio MCP server; 0.1.30 asked about every
// form through the unlisted fallback. Run from a shell, it forwards whatever
// JSON-RPC arrives on standard input to the server behind a Hub-held login, so
// those tool calls bypass Shield's MCP rules for that server. Decide it like
// the pack's other launches whose effects Shield can't see.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {decisions} from './policy.mjs';
import {authRelayCases} from './auth-relay-cases.mjs';

export const previous = packDirectory('hub', '0.1.30');
export const version = '0.1.31';
export const directory = packDirectory('hub', version);
export const relayCommand = ['mcp', 'auth', 'relay'];
export const relayRuleIds = ['mcp-auth-relay', 'mcp-auth-relay-help', 'mcp-auth-relay-help-short'];
const byId = (pack, id) => pack.rules.find(rule => rule.id === id);

// The relay rule, then its exact help rules, as every command in this pack
// has, placed after the headers helper's.
export async function hubAuthRelayPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const rule = structuredClone(byId(pack, 'mcp-auth-logout'));
  rule.id = relayRuleIds[0];
  rule.conditions.arguments.values = relayCommand;
  rule.decision = {...decisions.execute};
  rule.reason = 'Relay MCP messages from standard input to the server behind a Hub-held login, outside Shield\'s MCP tool rules.';
  const help = ['--help', '-h'].map((flag, index) => {
    const copy = structuredClone(byId(pack, index ? 'mcp-auth-headers-help-short' : 'mcp-auth-headers-help'));
    copy.id = relayRuleIds[index + 1];
    copy.conditions.arguments.values = [...relayCommand, flag];
    return copy;
  });
  const after = pack.rules.findIndex(entry => entry.id === 'mcp-auth-headers-help-short');
  pack.rules.splice(after + 1, 0, rule, ...help);
  return pack;
}

export const guide = `# canonic/hub ${version}

Requires Shield \`>=0.82.0, <1.0.0\`. Reviewed against the Hub 0.87.0 CLI and
MCP catalog.

This version decides \`hub mcp auth relay ADDRESS\`, the stdio MCP server that
\`hub setup\` writes for agents without a headers helper. It starts Hub's
per-user credential manager, like \`hub mcp auth headers\`, and forwards MCP
messages to Hub's own loopback passthrough, which serves them with a stored
login. Hub refuses an address that is not \`http://127.0.0.1\` or a port its
passthrough does not hold.

| Request | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`hub mcp auth relay\` with any address or options | Allow | Allow | Ask |
| \`hub mcp auth relay --help\` | Allow | Allow | Allow |

Run from a shell, the relay sends whatever arrives on standard input to the
remote MCP server, so Shield's rules for that server's tools don't see those
calls. Like \`process exec\` and \`mcp workspace-launch\`, Recommended allows it
and Strict asks. Agents that launch the relay from their MCP configuration
don't run it through Shield's command rules.

${executablePrefixGuide(['hub', 'hub.exe'])}

Other decisions follow [0.1.30](../0.1.30/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-auth-relay.test.mjs\`.
`;

export const authRelayCaseFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL(await authRelayCaseFile(), directory), JSON.stringify(authRelayCases, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await hubAuthRelayPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
