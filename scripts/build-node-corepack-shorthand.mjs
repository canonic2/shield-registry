import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { caseFileNames } from './fixture-files.mjs';
import { nodeCorepackShorthandCases } from './node-corepack-shorthand-cases.mjs';

export const previous = new URL('../packs/canonic/node/0.6.5/', import.meta.url);
export const candidate = new URL('../packs/canonic/node/0.6.6/', import.meta.url);
export const shorthandRule = 'corepack-pnpm-manager-script-shorthand';

export async function nodeCorepackShorthandPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = '0.6.6';
  const direct = pack.rules.find(rule => rule.id === 'manager-script-shorthand');
  const corepack = pack.rules.find(rule => rule.id === 'corepack-pnpm-manager-scripts');
  const builtins = direct.conditions.arguments.values[0].not.one_of;
  // The direct rule's leading option check only covers tokens before the
  // prefix. Also reject option tokens in the script slot after `corepack pnpm`.
  // Keep pnpm-specific commands and aliases outside the shared shorthand list.
  // https://github.com/pnpm/pnpm/blob/v10.21.0/pnpm/src/cmd/index.ts
  // https://pnpm.io/blog/releases/11.0
  const pnpmBuiltins = [
    'ci', 'clean', 'clean-install', 'completion', 'completion-server', 'docs', 'get', 'home', 'ic',
    'install-clean', 'install-completion', 'ln', 'pack-app', 'ping', 'pm', 'runtime', 'shim', 'with',
  ];
  const excluded = [...builtins, ...pnpmBuiltins].map(name => RegExp.escape(name));
  const script = { not: { regex: `^(?:$|(?s:-.*)|${excluded.join('|')})$` } };
  pack.rules.push({ ...direct, id: shorthandRule, conditions: {
    ...direct.conditions, executable: corepack.conditions.executable,
    arguments: { kind: 'sequence', prefix: ['pnpm', script], rest: { kind: 'any' } },
  } });
  return pack;
}

async function build() {
  const pack = await nodeCorepackShorthandPack();
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'corepack').rule_ids.push(shorthandRule);
  const cases = await caseFileNames(previous);
  await mkdir(candidate, { recursive: true });
  for (const name of ['LICENSE', ...cases]) await copyFile(new URL(name, previous), new URL(name, candidate));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL(`cases-${cases.length + 1}.json`, candidate), JSON.stringify(nodeCorepackShorthandCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), `# Node permissions 0.6.6

Loose and Recommended allow \`corepack pnpm check:example\` like the equivalent
direct pnpm script. Strict asks. The script name follows \`pnpm\` immediately.
Package-manager selection, built-in commands, leading options and explicit
execution modes keep their existing checks.

Other decisions follow [0.6.5](../0.6.5/README.md).

Generate with \`node scripts/build-node-corepack-shorthand.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/node-corepack-shorthand.test.mjs\`.
`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
