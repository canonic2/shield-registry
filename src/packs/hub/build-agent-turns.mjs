// Cover the agent terminal control Hub 0.92.0 added: `hub agent read`,
// `interrupt` and `answer`, and the `agent_interrupt` and `agent_answer` MCP
// tools. 0.2.1 asked about all of them as unlisted. Reading a terminal sends it
// nothing, like `agent watch`. Interrupting or answering steers an agent the
// way `agent message` does, and Hub refuses to answer permission prompts.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {agentTurnCases} from './agent-turn-cases.mjs';

export const previous = packDirectory('hub', '0.2.1');
export const version = '0.2.2';
export const directory = packDirectory('hub', version);

export const turnCommands = ['interrupt', 'answer'];
export const helpCommands = ['read', ...turnCommands];
export const tools = ['agent_interrupt', 'agent_answer'];
const reason = 'End an agent\'s running turn, or choose an option of a question it asks.';

const position = (entries, id) => {
  const index = entries.findIndex(candidate => candidate.id === id);
  if (index < 0) throw Error(`hub ${previous} has no ${id}`);
  return index;
};
const find = (entries, id) => entries[position(entries, id)];
const insertAfter = (entries, id, added) => entries.splice(position(entries, id) + 1, 0, ...added);

export async function agentTurnPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const {rules} = pack;

  find(rules, 'agent-watch').conditions.arguments.values[1].one_of.push('read');

  const turn = structuredClone(find(rules, 'agent-message'));
  Object.assign(turn, {id: 'agent-turn', reason});
  turn.conditions.arguments.values[1] = {one_of: turnCommands};
  const help = helpCommands.flatMap(command => ['help', 'help-short'].map(form => {
    const rule = structuredClone(find(rules, `agent-message-${form}`));
    rule.id = `agent-${command}-${form}`;
    rule.conditions.arguments.values[1] = command;
    return rule;
  }));
  insertAfter(rules, 'agent-message-files', [turn, ...help]);

  const tool = structuredClone(find(rules, 'mcp-agent_message'));
  Object.assign(tool, {id: 'mcp-agent_turn', reason});
  tool.conditions.tool = {one_of: tools};
  insertAfter(rules, 'mcp-agent_message', [tool]);
  find(rules, 'mcp-unlisted').conditions.tool.not.one_of.push(...tools);

  const {hub} = pack.mcp_integrations;
  hub.permissions = Object.fromEntries([...Object.entries(hub.permissions), ...tools.map(name => [name, 'allow'])]
    .sort(([a], [b]) => a < b ? -1 : 1));
  return pack;
}

/** The retained fixtures, then the agent turn cases. */
export async function caseFiles() {
  return [...await caseDocuments(previous), agentTurnCases]
    .map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/hub ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Reviewed against Hub 0.92.0, which added
commands that read an agent's terminal, end its running turn and answer its
questions.

| Request | 0.2.1 | 0.2.2 |
| --- | --- | --- |
| \`hub agent read\` | Ask | Allow |
| \`hub agent interrupt\` and the \`agent_interrupt\` MCP tool | Ask | Allow |
| \`hub agent answer\` and the \`agent_answer\` MCP tool | Ask | Allow |

Reading a terminal sends the agent nothing. Interrupting and answering steer an
agent the way \`hub agent message\` does. Hub refuses to answer permission
prompts through them, and \`agent_input.block_on_prompt: true\` in the project's
\`hub.yml\` refuses both at any prompt.

The other options Hub 0.92.0 added need no new decisions: \`--resume\` and
\`--end-on-done\` on \`agent start\`, \`rendered\` and \`tail\` on
\`agent_terminal_read\`, and \`--cwd\` on \`process exec\`, which Hub limits to
folders inside the checkout.

${executablePrefixGuide(['hub', 'hub.exe'])}

Everything else carries forward from [0.2.1](../0.2.1/README.md).

Regenerate with \`npm run build:pack -- hub\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-agent-turns.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await agentTurnPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
