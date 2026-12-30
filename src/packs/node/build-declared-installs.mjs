// Node 0.8.3, issue #151. Add the flag only to declared-dependency
// installs. Keep the folder check's grammar in sync with the rule.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry} from '../shared/action-settings.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases} from './declared-install-cases.mjs';
import {indexOptions, managerOptions} from './manager-inspection.mjs';
import {indexScripts, pnpmScripts} from './pnpm-scripts.mjs';

export const previous = packDirectory('node', '0.8.2');
export const version = '0.8.3';
export const directory = packDirectory('node', version);

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of ['npm-install', 'npm-folder-npm-install']) {
    const rule = findEntry(pack.rules, id);
    rule.conditions.arguments.flags.push('--package-lock-only');
    rule.requirements?.argument_paths.grammar.flags.push('--package-lock-only');
  }
  managerOptions(pack);
  pnpmScripts(pack);
  return pack;
}

export const commandIndex = async () => indexOptions(indexScripts(JSON.parse(await readFile(new URL('commands.json', previous)))));

export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = `# Node permissions ${version}

Refresh the lockfile for dependencies the project already declares with
\`npm install --package-lock-only --ignore-scripts --no-audit --no-fund\`.
This follows the same policy as a local install without package names.
Shield still checks the configured package manager and the folder named by
\`--prefix\`. Adding packages and global installs keep their own checks.

Use \`npm ci --offline\`, \`npm install --prefer-offline\` or \`yarn install --offline\`
for a local install. For options with values, use \`--name=value\`. A separate
word can name a new dependency. Options that change installation folders,
registries, configuration, script execution or trust checks still need review.

With \`package_manager\` set, another manager can print its version and
built-in help, such as \`pnpm --version\`, \`pnpm audit --help\` and
\`yarn npm audit -h\`. Scripts and package runners can pass those flags to
other programs, so they still follow the manager restriction.

To run a script without pnpm checking dependencies first, use
\`corepack pnpm --dir docs --config.verifyDepsBeforeRun=false build\` or
\`pnpm --config.verify-deps-before-run=false run test\`. The option may
precede or follow \`--dir\` or \`-C\`. Other configuration overrides and
values such as \`install\` still need review.

Other decisions follow [0.8.2](../0.8.2/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-declared-installs.test.mjs\`.
`;

if (isMain(import.meta.url))
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide, commands: await commandIndex()});
