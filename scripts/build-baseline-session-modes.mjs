// Baseline 0.21.6: extends the published 0.21.5 with Shield 0.69.0's session
// mode tools, without rewriting historical artifacts.
import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {shieldSessionModeCases} from './baseline-shield-cases.mjs';

export const version = '0.21.6';
export const previous = new URL('../packs/canonic/baseline/0.21.5/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
// Published fixtures and the command inventory are carried over byte for byte.
export const retained = ['LICENSE', 'commands.json', 'cases.json', 'cases-2.json', 'cases-3.json', 'cases-4.json', 'cases-5.json'];
export const ruleIds = ['shield-mcp-session-mode-show', 'shield-mcp-session-mode-set'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// Showing a mode reads one session's record. Setting a stricter mode applies
// at once and only refuses more; a looser one changes nothing until the user
// accepts Shield's own form, which an agent cannot answer. Shield validates
// the mode and session reference before either.
export function addSessionModes(pack) {
  const {server} = pack.rules.find(rule => rule.id === 'shield-mcp-inspection').conditions;
  pack.rules.push(
    {id: ruleIds[0], conditions: {domain: 'mcp', server, tool: 'session_mode_show'}, decision: 'allow',
      reason: 'Show how this session handles policy Asks and Denies.'},
    {id: ruleIds[1], conditions: {domain: 'mcp', server, tool: 'session_mode_set'}, decision: 'allow',
      reason: "Make this session's mode stricter at once, or open Shield's confirmation form for a looser one."},
  );
  return pack;
}

export async function sessionModeRelease() {
  const pack = addSessionModes(await read('pack.yml'));
  pack.version = version;
  return {'pack.yml': pack, 'cases-6.json': {schema_version: 1, cases: shieldSessionModeCases()}};
}

export const guide = `# Baseline permissions ${version}

All profiles allow Shield's session mode tools on a
[matching Shield connection](../0.19.0/README.md#shield-mcp):

- \`session_mode_show\` returns how a session handles policy Asks and Denies.
- \`session_mode_set\` makes a session stricter at once, such as
  \`deny-asks\`. A looser mode (\`allow-asks\`, \`allow-all\`, or \`default\`
  from \`deny-asks\`) opens Shield's confirmation form, and the mode changes
  only when the user accepts it. An agent cannot answer that form, so the
  host is not asked first.

Shield refuses an unknown mode or a missing session before changing anything.
Connections that do not match, such as another project, a wrapper or HTTP,
still ask.

The operator commands \`shield session mode\`, \`shield session grant\` and
\`shield session token\` stay reserved for the terminal, and their help is
allowed. Shield refuses an agent's \`shield session mode set\` and
\`shield session token create\` itself in every profile, so an agent cannot
loosen its own session from a shell.

Shield 0.69.0 and later provide these tools. Older Shield versions do not list
them, so the rules have no effect there. This release keeps the Shield
\`>=0.66.0, <1.0.0\` engine range.

Other rules and requirements match [Baseline 0.21.5](../0.21.5/README.md).

Generate with \`node scripts/build-baseline-session-modes.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-session-modes.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of retained) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await sessionModeRelease()))
    await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
