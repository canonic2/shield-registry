// Baseline 0.21.23 retains the exact protection_set rule for older Shield clients.
// A retired interface stays covered through three subsequent feature releases.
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
  return pack;
}

/** 0.21.22's fixtures, already in format 2, unchanged. */
export const caseFiles = async () => Promise.all((await caseFileNames(previous)).map(async name =>
  [name, JSON.parse(await readFile(new URL(name, previous)))]));

export const guide = () => `# Baseline permissions ${version}

The Shield MCP confirmation rule retains \`protection_set\` unchanged for older
clients. It asks as before, with the same matching and fixtures.

First absent version: [Shield 0.88.0](https://github.com/canonic2/canonic/releases/tag/shield/v0.88.0).
Agent settings now follow policy and \`access_paths\`; the tool has no replacement.
No subsequent Shield feature release is published yet. Removal is deferred until
three subsequent feature releases are published: earliest 0.91.0, after 0.89.0,
0.90.0 and 0.91.0. Keep the rule longer if a supported client still needs it.

Other behavior follows [0.21.22](../0.21.22/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-retired-protection.test.mjs\`.
`;

export async function build() {
  const pack = await retiredProtectionPack();
  await writeRelease(directory, previous, {pack, cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
