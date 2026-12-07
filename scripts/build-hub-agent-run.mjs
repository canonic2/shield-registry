import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { hubAgentRunCases } from './hub-agent-run-cases.mjs';

export const version = '0.1.24';
export const previous = packDirectory('hub', '0.1.23');
export const destination = packDirectory('hub', version);

export async function hubAgentRunPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const legacy = pack.rules.find(rule => rule.id === 'mcp-agent_run_relay');
  const unlisted = pack.rules.find(rule => rule.id === 'mcp-unlisted');
  pack.version = version;
  pack.rules.splice(pack.rules.indexOf(legacy), 0, {
    ...legacy,
    id: 'mcp-agent_run',
    conditions: { ...legacy.conditions, tool: 'agent_run' },
  });
  unlisted.conditions.tool.not.one_of.push('agent_run');
  return pack;
}

const guide = `# canonic/hub ${version}

The \`agent_run\` MCP tool lets Hub run a foreground Codex or Claude Code
agent in a workspace. The starting MCP client presents the child's questions
and approvals for the operator to answer. All profiles allow the call and
follow-ups using a token Hub issued to the starting connection.

Hub versions that expose \`agent_run_relay\` use the same permission. Its
coverage remains until three subsequent Hub feature releases after the
first published release that uses only \`agent_run\`. Verify that release
before starting the retirement window.

See [0.1.22](../0.1.22/README.md) for other agent operations and
[0.1.20](../0.1.20/README.md) for other Hub permissions.

Generate with \`node scripts/build-hub-agent-run.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub scripts/hub-agent-run.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, { recursive: true });
  const fixtures = await caseFileNames(previous);
  for (const name of ['commands.json', 'LICENSE', ...fixtures]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  const pack = await hubAgentRunPack();
  await writeFile(new URL('pack.yml', destination), JSON.stringify(pack) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, destination), JSON.stringify(hubAgentRunCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
