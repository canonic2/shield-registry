// Allow built-in help for the Testrun commands that ask before running
// programs. Testrun prints help and exits before a command starts; a help
// flag after `--` is a program argument or goal path, not a request for help.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {programHelpCases} from './program-help-cases.mjs';

export const previous = packDirectory('testrun', '0.2.23');
export const version = '0.2.24';
export const directory = packDirectory('testrun', version);

export const executables = ['cli-testrun', 'local-cli-testrun', 'home-cli-testrun'];
const helpFlags = ['--help', '-h'];

// These reviews are option grammars, which an added Allow cannot outrank, so
// a help flag excludes the request from the review itself.
export const reviewedOptions = ['connect', 'act', 'save'];

// These reviews match only the command words, so a narrower Allow outranks
// them when a help flag is present, whatever other options come with it.
export const helpCommands = {suite: ['suite', 'run'], snapshots: ['snapshot', 'accept']};

const byId = (pack, id) => pack.rules.find(rule => rule.id === id);

export async function programHelpPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const executable of executables) {
    for (const name of reviewedOptions) {
      const grammar = byId(pack, `${executable}-program-${name}`).conditions.arguments;
      grammar.flags.push(...helpFlags);
      grammar.forbid = [...helpFlags];
    }
    for (const [name, words] of Object.entries(helpCommands)) {
      const review = byId(pack, `${executable}-program-${name}`);
      const rule = structuredClone(review);
      rule.id = `${executable}-help-${name}`;
      rule.decision = {loose: 'allow', recommended: 'allow', strict: 'allow'};
      rule.reason = 'Print built-in help for a command.';
      rule.conditions.arguments = {
        kind: 'options', prefix: [...words], leading: rule.conditions.arguments.leading,
        flags: ['--json', ...helpFlags], values: ['--target'], operands: true, unknown_options: 'skip',
        require_any: [...helpFlags],
      };
      pack.rules.splice(pack.rules.indexOf(review) + 1, 0, rule);
    }
  }
  return pack;
}

export async function programHelpInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const {rule_ids: ids} of inventory.commands)
    for (const executable of executables)
      for (const name of Object.keys(helpCommands)) {
        const index = ids.indexOf(`${executable}-program-${name}`);
        if (index >= 0) ids.splice(index + 1, 0, `${executable}-help-${name}`);
      }
  return inventory;
}

export const guide = `# canonic/testrun ${version}

Requires Shield \`>=0.82.0, <1.0.0\`.

Built-in help for the commands that run programs is Allow in every profile.
\`--help\` and \`-h\` print help and exit before the command starts, so
\`testrun suite run --help\` no longer asks as if it ran a suite.

| Request | With \`--help\` or \`-h\` | Otherwise |
| --- | --- | --- |
| \`testrun suite run\` | Allow | Ask |
| \`testrun snapshot accept\` | Allow | Ask |
| \`testrun connect --kind KIND\` | Allow | Ask |
| \`testrun act --target\` with a program target | Allow | Ask |
| \`testrun disconnect --save-goal PATH\` | Allow | Ask |

Help is Allow with any other options, including ones this pack doesn't know. A
help flag after \`--\` is a program argument or a goal path, so the command's
review still applies.

Everything else carries forward from [0.2.23](../0.2.23/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-help.test.mjs\`.
`;

export const helpCaseFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', ...await caseFileNames(previous)])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL(await helpCaseFile(), directory), JSON.stringify(programHelpCases, null, 2) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify(await programHelpInventory(), null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await programHelpPack()) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
