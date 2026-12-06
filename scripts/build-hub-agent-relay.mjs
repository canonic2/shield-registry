import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.1.23';
export const previous = packDirectory('hub', '0.1.22');
export const destination = packDirectory('hub', version);

export async function hubAgentRelayPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const start = pack.rules.find(rule => rule.id === 'mcp-agent_start');
  const unlisted = pack.rules.find(rule => rule.id === 'mcp-unlisted');
  const tool = 'agent_run_relay';
  pack.version = version;
  pack.rules.splice(pack.rules.indexOf(start) + 1, 0, {
    id: `mcp-${tool}`,
    decision: { ...start.decision },
    conditions: { ...start.conditions, tool },
    reason: 'Run a foreground workspace agent and present its input requests for the starting user to answer.',
  });
  unlisted.conditions.tool.not.one_of.push(tool);
  return pack;
}

export function hubAgentRelayCases() {
  const inputs = [
    ['codex', 'agent_run_relay', { kind: 'codex', workspace: 'feature', prompt: 'Read the Acme report.' }],
    ['claude', 'agent_run_relay', { kind: 'claude', prompt: 'Read the Acme report.' }],
    ['resume', 'agent_run_relay', { kind: 'codex', prompt: 'Summarize the report.', resume: 'agent-relay-resume:fixture' }],
    ['malformed', 'agent_run_relay', { kind: 7, prompt: null }],
    ['unknown', 'agent_run_relay_extra', {}],
  ];
  const cases = ['loose', 'recommended', 'strict'].flatMap(profile => inputs.map(([name, tool, args]) => ({
    name: `mcp-agent-relay-${name}-${profile}`,
    profile,
    mcp: { hub: {
      transport: { type: 'defaults', pack: 'canonic/hub', integration: 'hub' },
      agents: { codex: 'hub' },
      packs: { 'canonic/hub': 'hub' },
    } },
    input: { kind: 'mcp', server: 'hub', tool, arguments: args, original_input: {} },
    expected: name === 'unknown' && profile !== 'loose' ? 'ask' : 'allow',
  })));
  return { schema_version: 1, cases };
}

const guide = `# canonic/hub ${version}

The \`agent_run_relay\` MCP tool uses the same decision as \`agent_start\`.
All profiles let Hub run a foreground Codex or Claude Code agent in a
workspace. The starting MCP client presents the child's questions, and the
operator supplies any answer or approval through the client. A follow-up
using a token Hub issued to the starting connection uses the same permission.

See [0.1.22](../0.1.22/README.md) for the rest of the agent operations and
[0.1.20](../0.1.20/README.md) for other Hub permissions.

Generate with \`node scripts/build-hub-agent-relay.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/hub-agent-relay.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  const fixtures = await caseFileNames(previous);
  for (const name of ['commands.json', 'LICENSE', ...fixtures]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  const pack = await hubAgentRelayPack();
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  const cases = new URL(`cases-${fixtures.length + 1}.json`, destination);
  await writeFile(cases, JSON.stringify(hubAgentRelayCases(), null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
