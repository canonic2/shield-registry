// Baseline 0.21.23: drop Shield's retired protection_set tool.
//
// Shield no longer has a protected-file setting: agent settings files follow
// the project's policy and access_paths like other files, and its MCP server
// has no protection_set tool. The confirmation rule stops naming it. Shield
// tools this pack does not list already ask, so a Shield that still offers the
// tool keeps asking for it and the retained fixture is unchanged.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';

export const version = '0.21.23';
export const previous = packDirectory('baseline', '0.21.22');
export const directory = packDirectory('baseline', version);
export const confirmationRule = 'shield-mcp-confirmation';
export const retiredTool = 'protection_set';

export async function retiredProtectionPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const tools = pack.rules.find(rule => rule.id === confirmationRule)?.conditions.tool.one_of;
  if (!tools?.includes(retiredTool)) throw Error(`Baseline rule ${confirmationRule} does not list ${retiredTool}`);
  tools.splice(tools.indexOf(retiredTool), 1);
  return pack;
}

/** 0.21.22's fixtures, already in format 2, unchanged. */
export const caseFiles = async () => Promise.all((await caseFileNames(previous)).map(async name =>
  [name, JSON.parse(await readFile(new URL(name, previous)))]));

export const guide = () => `# Baseline permissions ${version}

Shield's MCP confirmation rule no longer names \`protection_set\`. Shield
removed the tool with its protected-file setting: agent settings files such as
\`.mcp.json\` follow the project's rules and \`access_paths\` like other files.
A Shield that still offers \`protection_set\` keeps asking for it, because
Baseline asks for every Shield tool it does not list.

Other behavior follows [0.21.22](../0.21.22/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-retired-protection.test.mjs\`.
`;

export async function build() {
  const pack = await retiredProtectionPack();
  await writeRelease(directory, previous, {pack, cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
