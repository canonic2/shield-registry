// Node 0.7.1: scripts in every folder the agent may write.
//
// 0.7.0 ran `node FILE` without asking only for project files, so a throwaway
// script in the session scratchpad asked on every run, with a reason that told
// the agent to run a project script (canonic issue #1061). An agent can already
// write a script in the project and run it, so one in another approved write
// folder adds nothing. Shield 0.92.0 is the first release that accepts execution
// trust for those folders.
//
// The project rules stay beside the new ones, because a project can be readable
// without being an approved write folder.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {workingScriptCases} from './working-script-cases.mjs';

export const version = '0.7.1';
export const previous = packDirectory('node', '0.7.0');
export const directory = packDirectory('node', version);
export const shieldRange = '>=0.92.0, <1.0.0';
export const addedRules = ['node-working-script', 'node-trusted-working-script'];

export async function workingScriptsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = shieldRange;
  const project = pack.rules.find(rule => rule.id === 'node-project-script');
  const trusted = pack.rules.find(rule => rule.id === 'node-trusted-project-script');
  if (!project?.requirements || !trusted) throw Error('Node 0.7.0 script rules changed');
  // As a condition, a failed project check leaves the script to the other rules.
  project.conditions.argument_paths = project.requirements.argument_paths;
  project.reason = 'Run a project script with node.';
  for (const field of ['requirements', 'on_unmet', 'guidance']) delete project[field];

  const writable = {within: {root: 'write'}};
  const working = {...structuredClone(project), id: 'node-working-script',
    reason: 'Run a script in an approved write folder, such as the session scratchpad, with node.'};
  working.conditions.argument_paths.operands.path = writable;
  const trustedWorking = {...structuredClone(trusted), id: 'node-trusted-working-script',
    reason: 'Run an existing script in an approved write folder, including its imports and child processes.'};
  trustedWorking.conditions.cwd = writable;
  Object.assign(trustedWorking.conditions.argument_paths.operands.path, writable);
  pack.rules.push(working, trustedWorking);
  return pack;
}

export const caseFiles = async () => [...await caseDocuments(previous), workingScriptCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Node permissions ${version}

Requires Shield \`${shieldRange}\`, the first release that accepts execution trust
for approved write folders.

\`node FILE\` runs a script in any approved write folder without asking. That
includes the agent's temporary folders and its session scratchpad.

| Request | 0.7.0 | ${version} |
| --- | --- | --- |
| \`node FILE\` with an existing script in the project | Allow | Allow |
| \`node FILE\` with an existing script in the session scratchpad or another approved write folder | Ask | Allow |
| \`node FILE\` with a script anywhere else, including a folder approved only for reading | Ask | Ask |
| \`-e\`, \`-p\`, \`-r\`, \`--import\` or a set \`NODE_OPTIONS\` | Ask | Ask |

Shield checks the script's real location, after links. The script itself can do
anything your account can, as a project script can.

Everything else follows [0.7.0](../0.7.0/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-working-scripts.test.mjs\`.
`;

/** The command index, with each added rule under the executables it names. */
export async function inventory() {
  const [pack, index] = [await workingScriptsPack(), JSON.parse(await readFile(new URL('commands.json', previous)))];
  for (const command of index.commands) for (const rule of pack.rules.filter(entry => addedRules.includes(entry.id)))
    if (rule.conditions.executable.one_of.includes(command.name)) command.rule_ids.push(rule.id);
  return index;
}

export async function build() {
  await writeRelease(directory, previous, {pack: await workingScriptsPack(), cases: await caseFiles(), guide: guide(),
    commands: `${JSON.stringify(await inventory(), null, 2)}\n`});
}

if (isMain(import.meta.url)) await build();
