// Node 0.6.8: `yarn node --version` prints the version of the Node runtime Yarn
// launches, which can differ from the `node` the shell resolves. 0.5.1 allowed
// the probe only with an explicit `--cwd`; without it the request matched no
// listed Yarn command and the `manager-unlisted` fallback reviewed it, while
// Baseline's fallback refused it (issue #56). The plain form now takes the same
// decision as the `--cwd` forms: Loose and Recommended allow, and Strict asks
// because Yarn can load project configuration, plugins and a `yarnPath`
// release. Any other Node argument, inline code or a preload keeps its review.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeYarnNodeVersionCases } from './node-yarn-node-version-cases.mjs';

export const version = '0.6.8';
export const previous = new URL('../packs/canonic/node/0.6.7/', import.meta.url);
export const candidate = new URL(`../packs/canonic/node/${version}/`, import.meta.url);
export const yarnNodeVersionRule = 'yarn-node-version';

export async function nodeYarnNodeVersionPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const cwdForm = pack.rules.find(rule => rule.id === 'yarn-cwd-node-version');
  pack.rules.push({
    id: yarnNodeVersionRule,
    conditions: {
      ...structuredClone(cwdForm.conditions),
      arguments: {kind: 'sequence', prefix: ['node', {one_of: ['--version', '-v']}], rest: {kind: 'none'}},
    },
    decision: {...cwdForm.decision},
    reason: cwdForm.reason,
  });
  return pack;
}

export async function nodeYarnNodeVersionInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands.filter(command => ['yarn', 'yarnpkg'].includes(command.name)))
    command.rule_ids.push(yarnNodeVersionRule);
  return inventory;
}

const guide = `# Node permissions ${version}

Loose and Recommended allow \`yarn node --version\` and \`yarn node -v\` (also
through \`yarnpkg\`) from inside the project, the same as the
\`yarn --cwd DIR node --version\` form from [0.5.1](../0.5.1/README.md). It
prints the version of the Node runtime Yarn launches, which can differ from the
\`node\` the shell finds. Strict asks because Yarn can load project
configuration, plugins and a \`yarnPath\` release. Any other Node argument,
inline code, a preload or a project that selects another package manager keeps
its existing decision.

Other decisions follow [0.6.7](../0.6.7/README.md).

Generate with \`node scripts/build-node-yarn-node-version.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-yarn-node-version.test.mjs\`.
`;

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await nodeYarnNodeVersionPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await nodeYarnNodeVersionInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(nodeYarnNodeVersionCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}
