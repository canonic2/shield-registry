// Node 0.6.15: decide `corepack <manager>@<version> …` like `corepack <manager> …`.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {corepackVersionCases} from './corepack-version-cases.mjs';

export const version = '0.6.15';
export const previous = packDirectory('node', '0.6.14');
export const directory = packDirectory('node', version);
export const inspectionRule = 'corepack-pnpm-manager-inspection';

// Corepack runs `<name>@<version|tag>` as the named package manager, fetching
// that release like it fetches the version `packageManager` declares. Accept
// versions, dist-tags and `+sha…` integrity suffixes, but no URL or path.
const managers = new Set(['npm', 'npx', 'pnpm', 'pnpx', 'yarn', 'yarnpkg']);
export const versionSuffix = '@[0-9A-Za-z][0-9A-Za-z.+-]*';

/** The matcher with an optional version, or undefined when it names no package manager. */
export function versioned(matcher) {
  const names = typeof matcher === 'string' ? [matcher] : matcher?.one_of;
  if (!Array.isArray(names) || !names.length || !names.every(name => managers.has(name))) return undefined;
  return {regex: `^(?:${names.join('|')})(?:${versionSuffix})?$`};
}

export const isCorepackRule = rule => rule.conditions?.executable?.one_of?.includes('corepack');

// Rewrite the manager token wherever a Corepack rule names it: argument
// conditions, risk-token prefixes, requirements and path grammars. Returns the
// number of tokens rewritten.
function rewrite(node) {
  if (Array.isArray(node)) return node.reduce((count, item) => count + rewrite(item), 0);
  if (!node || typeof node !== 'object') return 0;
  let count = 0;
  for (const key of ['prefix', 'values']) {
    if (key === 'values' && node.kind !== 'prefix') continue;
    const replacement = Array.isArray(node[key]) && versioned(node[key][0]);
    if (replacement) {
      node[key][0] = replacement;
      count++;
    }
  }
  for (const value of Object.values(node)) count += rewrite(value);
  return count;
}

export async function nodeCorepackVersionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // The Corepack route of `pnpm list` kept an older, narrower grammar than the
  // direct rule. Use the direct rule's arguments after the manager token.
  const direct = pack.rules.find(rule => rule.id === 'manager-inspection').conditions.arguments;
  const corepack = pack.rules.find(rule => rule.id === inspectionRule).conditions;
  corepack.arguments = {...structuredClone(direct), prefix: [corepack.arguments.prefix[0], ...direct.prefix]};
  for (const rule of pack.rules.filter(isCorepackRule)) rewrite(rule);
  return pack;
}

const guide = `# Node permissions ${version}

Requires Shield 0.85.0 or later, as [0.6.14](../0.6.14/README.md).

Corepack runs a pinned package manager when its name carries a version, a
dist-tag or an integrity suffix. These requests now decide exactly like the
same request without the version, in every profile:

\`\`\`sh
corepack pnpm@11.9.0 list --depth -1
corepack pnpm@latest run build
corepack yarn@4.5.0 why react
corepack npm@10.9.0 ls
\`\`\`

This covers every Corepack rule: inspection, scripts, installs, folder and
workspace forms, credential and global-operation boundaries, and the
unlisted-command review, so an unfamiliar versioned command asks instead of
falling through to Baseline's refusal. A version written as a URL or a path is
not a version and keeps its review.

\`corepack pnpm list\`, \`why\`, \`outdated\` and \`info\` now accept the same
options as direct \`pnpm list\`, such as \`--depth -1\`, and the same
\`ll\`, \`la\`, \`explain\`, \`root\` and \`bin\` commands. Other decisions
follow 0.6.14.

Source: [Corepack](https://github.com/nodejs/corepack#corepack-binary-nameversion--args).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-corepack-versions.test.mjs\`.
`;

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await nodeCorepackVersionsPack()) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(corepackVersionCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
