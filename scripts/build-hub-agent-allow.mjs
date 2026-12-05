import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { compactSelectors, packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { hubPack } from './hub-policy.mjs';

export const version = '0.1.22';
export const previous = packDirectory('hub', '0.1.21');
export const destination = packDirectory('hub', version);

const agentRules = new Set(['agent-attach', 'agent-message', 'agent-message-files', 'agent-report', 'agent-stop',
  'mcp-agent_message', 'mcp-agent_report', 'mcp-agent_stop']);

export function hubAgentAllowPack() {
  const pack = hubPack();
  pack.version = version;
  pack.description = pack.description.replace('arbitrary commands, agent prompts,', 'arbitrary commands,');
  for (const rule of pack.rules) {
    if (agentRules.has(rule.id)) rule.decision = { loose: 'allow', recommended: 'allow', strict: 'allow' };
  }
  // Classify agent operations before grouping equivalent selectors so other
  // routine tools and arbitrary-process execution keep their own decisions.
  return compactSelectors(pack).pack;
}

const agentCases = /^(?:cli-agent-(?:attach(?:-resume-capture|-selected-project|-missing-execution)?|message|report(?:-json|-malformed)?|stop)|mcp-tool-agent_(?:message|report|stop)|mcp-agent-report-(?:question|missing-text|malformed))-(?:loose|recommended|strict)$/;

export async function hubAgentAllowCases(name) {
  const document = JSON.parse(await readFile(new URL(name, previous)));
  for (const row of document.cases) {
    if (agentCases.test(row.name)) row.expected = 'allow';
  }
  return document;
}

const guide = `# canonic/hub ${version}

The Hub pack allows its supported sub-agent operations in every profile.
This includes CLI \`agent attach\` and \`agent attach --resume-capture\`,
and CLI and MCP operations for messaging, reporting and stopping agents.
Attachment takes keyboard control of the terminal. MCP terminal reads
continue to return bounded output owned by the calling connection.

Prompt files still need to be inside approved read roots and away from
protected paths. Hub still validates agent requests and applies its own
confirmation rules. See [0.1.20](../0.1.20/README.md) for other operations.

Generate with \`node scripts/build-hub-agent-allow.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/hub-agent-allow.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  const pack = hubAgentAllowPack();
  const rule_ids = pack.rules.filter(rule => rule.conditions.domain === 'argv').map(rule => rule.id);
  const inventory = { schema_version: 1, commands: ['hub', 'hub.exe'].map(name => ({ name, rule_ids })) };
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(inventory, null, 2) + '\n');
  for (const name of await caseFileNames(previous)) {
    await writeFile(new URL(name, destination), JSON.stringify(await hubAgentAllowCases(name), null, 2) + '\n');
  }
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', destination));
  await writeFile(new URL('README.md', destination), guide);
}
