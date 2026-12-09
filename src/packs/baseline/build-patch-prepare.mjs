// Baseline 0.21.17: extends the published 0.21.16 with Shield 0.81.0's
// patch_prepare tool, without rewriting historical artifacts.
import {readFile, writeFile, copyFile, mkdir} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {shieldPatchPrepareCases} from './shield-cases.mjs';

export const version = '0.21.17';
export const previous = new URL('../../../packs/canonic/baseline/0.21.16/', import.meta.url);
export const destination = new URL(`../../../packs/canonic/baseline/${version}/`, import.meta.url);
export const fixture = 'cases-14.json';
export const ruleIds = ['shield-mcp-patch-prepare'];
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

// Published fixtures, the license and the command inventory carry over byte
// for byte; the new fixture file follows them.
export const retained = async () => ['LICENSE', 'commands.json', ...await caseFileNames(previous)];

// Preparation reads file metadata and project or Hub registration evidence. It
// opens neither the patch file nor target contents, grants no permission and
// makes no edit. Codex then applies the payload through its own apply_patch,
// which Shield's native hook checks file by file.
export function addPatchPrepare(pack) {
  const {server} = pack.rules.find(rule => rule.id === 'shield-mcp-inspection').conditions;
  pack.rules.push({id: ruleIds[0], conditions: {domain: 'mcp', server, tool: 'patch_prepare'}, decision: 'allow',
    reason: 'Prepare a Git diff for Codex apply_patch; this reads file metadata only and edits nothing.'});
  return pack;
}

export async function patchPrepareRelease() {
  const pack = addPatchPrepare(await read('pack.yml'));
  pack.version = version;
  return {'pack.yml': pack, [fixture]: {schema_version: 1, cases: shieldPatchPrepareCases()}};
}

export const guide = `# Baseline permissions ${version}

All profiles allow Shield's \`patch_prepare\` tool on a
[matching Shield connection](../0.19.0/README.md#shield-mcp). It turns an
inline Git diff into one native Codex \`apply_patch\` payload for the enrolled
project or a verified Hub checkout of it. Preparation reads file metadata and
registration evidence only: it opens no file contents, grants no permission and
edits nothing. Codex applies the payload with its own tool, and Shield's native
hook checks every file in it. Connections that do not match, such as another
project, a wrapper or HTTP, still ask.

Shield 0.81.0 and later provide the tool. Older Shield versions do not list it,
so the rule has no effect there. This release keeps the Shield
\`>=0.79.0, <1.0.0\` engine range.

Other rules and requirements match [Baseline 0.21.16](../0.21.16/README.md).

Generate with \`node scripts/build-baseline-patch-prepare.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-patch-prepare.test.mjs\`.

Licensed under MIT.
`;

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of await retained()) await copyFile(new URL(name, previous), new URL(name, destination));
  for (const [name, document] of Object.entries(await patchPrepareRelease()))
    await writeFile(new URL(name, destination), name === 'pack.yml' ? JSON.stringify(document) + '\n' : JSON.stringify(document, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}

if (isMain(import.meta.url)) await build();
