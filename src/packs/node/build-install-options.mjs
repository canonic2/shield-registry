import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {installOptionsCases} from './install-options-cases.mjs';

export const version = '0.6.14';
export const previous = packDirectory('node', '0.6.13');
export const directory = packDirectory('node', version);
export const installRule = rule => /(?:^|-)pnpm-install$/.test(rule.id) && !rule.conditions.arguments.leading;

// A tail containing only option tokens cannot select additional packages.
// Do not consume a following word as an unknown option's value: it might be
// an added dependency. Callers can use --name=value for such options.
// Destination, code/configuration, registry and trust overrides retain review.
const overrides = ['dir', 'global', 'global-dir', 'global-bin-dir', 'store-dir', 'cache-dir', 'state-dir',
  'modules-dir', 'virtual-store-dir', 'lockfile-dir', 'prefix', 'registry', 'userconfig', 'globalconfig',
  'config-dir', 'pnpmfile', 'use-pnpmfile', 'use-yarnrc', 'env-file', 'workspace-dir', 'workspace-packages',
  'proxy', 'https-proxy', 'cafile', 'cert', 'key', 'update-checksums', 'dangerously-allow-all-builds',
  'allow-build', 'verify-store-integrity', 'strict-ssl', 'trust-lockfile'];
const reviewedOption = `(?s)(?:|[^-].*|-|--|-[^-].+|-C|-g|--config[.=].*|--@[^=]+:registry(?:=.*)?|--(?:no-)?(?:${overrides.join('|')})(?:=.*)?)`;

export async function nodeInstallOptionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const folderPaths = pack.rules.find(rule => rule.id === 'pnpm-folder-pnpm-install').requirements.argument_paths.options;
  for (const rule of pack.rules.filter(installRule)) {
    // Retain the existing closed grammar for options with their original
    // semantics, such as --ignore-scripts. The sequence is a separate rule so
    // no existing allowance is removed by the effect exclusions above.
    const flexible = structuredClone(rule);
    flexible.id += '-options';
    flexible.conditions.arguments = {kind: 'sequence', prefix: rule.conditions.arguments.prefix,
      rest: {kind: 'each', match: {not: {regex: reviewedOption}}, min: 0, max: 256}};
    if (rule.id.startsWith('corepack-pnpm-pnpm-dir')) {
      // A lexical relative folder can still be a symlink or protected folder.
      flexible.requirements = {argument_paths: {
        grammar: {kind: 'options', prefix: ['pnpm'], flags: [], values: ['--dir', '-C'],
          operands: true, unknown_options: 'skip', require_any: ['--dir', '-C']},
        options: structuredClone(folderPaths)}};
      flexible.on_unmet = {decision: 'ask', message: 'Use a package folder in approved writable paths, outside protected settings.'};
    }
    flexible.reason = 'Install declared project dependencies with option-only arguments; destination, configuration and trust overrides require review. Strict asks.';
    pack.rules.push(flexible);
  }
  return pack;
}

export async function nodeInstallOptionsInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  const pack = await nodeInstallOptionsPack();
  for (const command of inventory.commands) for (const rule of pack.rules.filter(installRule))
    if (command.rule_ids.includes(rule.id)) command.rule_ids.push(`${rule.id}-options`);
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Node permissions ${version}

Requires Shield 0.85.0 or later, as [0.6.13](../0.6.13/README.md).

Plain pnpm installs accept flag options and options written as \`--name=value\`
without a list of output options. For example:

\`\`\`sh
corepack pnpm install --reporter=append-only
pnpm install --no-frozen-lockfile --lockfile-only
\`\`\`

Loose and Recommended allow these installs; Strict asks. This includes \`pn\`,
\`i\`, existing filter/recursive forms and their Corepack routes. The operation
installs the project's declared dependencies and may run lifecycle scripts.

Package operands still use the dependency-addition rules. Unknown detached
option values cannot be distinguished from packages: use \`--name=value\`.
The checked leading folder form keeps its existing option grammar.
Destination, registry, configuration, code-loading and trust overrides retain
review. Code/configuration path preconditions and the chosen package manager
still apply. Other decisions follow 0.6.13.

Sources: [pnpm install](https://pnpm.io/cli/install) and
[pnpm CLI](https://pnpm.io/pnpm-cli).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-install-options.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await nodeInstallOptionsPack()) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify(await nodeInstallOptionsInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(installOptionsCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
