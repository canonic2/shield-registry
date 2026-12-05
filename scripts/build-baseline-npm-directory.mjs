import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.21.10';
export const previous = new URL('../packs/canonic/baseline/0.21.9/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
export const nodePrevious = new URL('../packs/canonic/node/0.6.6/', import.meta.url);
export const nodeDestination = new URL('../packs/canonic/node/0.6.7/', import.meta.url);

function appendNpmDirectoryRoutes(pack, scriptRuleId) {
  const script = pack.rules.find(rule => rule.id === scriptRuleId);
  const path = { within: { root: 'write' }, exclude: ['.git', '.shield', '.config/shield', '.codex', '.claude', '.agents', '.aws', '.ssh']
    .map(path => ({ root: 'write', path })) };
  for (const [label, option] of [['prefix', '--prefix'], ['short-prefix', '-C']]) {
    // Keep the selector visible. On current Shield, directory-option
    // rewriting still fails for approved write roots outside the project.
    const grammar = { kind: 'options', prefix: script.conditions.arguments.values,
      leading: { flags: [], values: [{ name: option, repeat: 'forbid', match: { regex: '[^-\\r\\n][^\\r\\n]*' } }],
        short_attached: false, short_clusters: false }, flags: [], values: [], operands: true,
      require_all: [option] };
    pack.rules.push({ ...script, id: `${scriptRuleId}-checked-${label}`, conditions: { ...script.conditions, arguments: grammar },
      requirements: { argument_paths: { grammar, options: { [option]: { path } } } },
      on_unmet: { decision: 'deny', message: 'Use an npm script folder that resolves inside the project or an approved writable folder.' } });
  }
}

async function npmDirectoryPack(root, release, scriptRule) {
  const pack = JSON.parse(await readFile(new URL('pack.yml', root)));
  pack.version = release;
  appendNpmDirectoryRoutes(pack, scriptRule);
  return pack;
}

export const baselineNpmDirectoryPack = () => npmDirectoryPack(previous, version, 'scripts-npm');
export const nodeNpmDirectoryPack = () => npmDirectoryPack(nodePrevious, '0.6.7', 'npm-scripts');

export const guide = `# Baseline permissions ${version}

Baseline applies its ordinary script review to \`npm --prefix DIRECTORY test\`
and \`npm -C DIRECTORY run build\` when the selected path resolves inside the
project or an approved writable folder. Use one selector before the script
command and put script flags after \`--\`. Node pack 0.6.7 supplies its ordinary
script decision for the same forms when installed.

See [Baseline 0.21.9](../0.21.9/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-npm-directory.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-npm-directory.test.mjs\`.
`;

const nodeGuide = `# Node permissions 0.6.7

Loose and Recommended allow \`npm --prefix DIRECTORY test\` and
\`npm -C DIRECTORY run build\` for a directory inside the project or an
approved writable root. Strict asks. Use one selector before the script
command and put script flags after \`--\`.

Other decisions follow [Node 0.6.6](../0.6.6/README.md).

Generate with \`node scripts/build-baseline-npm-directory.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/baseline-npm-directory.test.mjs\`.
`;

async function build(from, to, pack, readme) {
  await mkdir(to, { recursive: true });
  for (const name of ['LICENSE', ...await caseFileNames(from)]) await copyFile(new URL(name, from), new URL(name, to));
  const inventory = JSON.parse(await readFile(new URL('commands.json', from)));
  inventory.commands.find(command => command.name === 'npm').rule_ids.push(...pack.rules.slice(-2).map(rule => rule.id));
  await writeFile(new URL('commands.json', to), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL('pack.yml', to), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', to), readme);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await build(previous, destination, await baselineNpmDirectoryPack(), guide);
  await build(nodePrevious, nodeDestination, await nodeNpmDirectoryPack(), nodeGuide);
}
