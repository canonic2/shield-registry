import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {selfUpdateCases} from './self-update-cases.mjs';

export const previous = packDirectory('testrun', '0.3.1');
export const version = '0.3.2';
export const directory = packDirectory('testrun', version);

const executables = ['cli-testrun', 'local-cli-testrun', 'home-cli-testrun'];

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const leading = {flags: ['--json'], values: ['--target'], interleaved: true};
  for (const executable of executables) {
    const base = pack.rules.find(rule => rule.id === executable);
    pack.rules.push({
      id: `${executable}-update`,
      reason: 'Download and replace the installed Testrun executable and its bundled resources.',
      decision: 'ask',
      conditions: {
        domain: 'argv',
        executable: structuredClone(base.conditions.executable),
        arguments: {
          kind: 'options',
          prefix: ['update'],
          leading: structuredClone(leading),
          flags: ['--json', '--check', '--help', '-h'],
          values: ['--target'],
          operands: true,
          unknown_options: 'skip',
          forbid: ['--check', '--help', '-h'],
        },
      },
    });
  }
  return pack;
}

export async function buildInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const {rule_ids: ids} of inventory.commands) {
    for (const executable of executables) {
      ids.push(`${executable}-update`);
    }
  }
  return inventory;
}

export const caseFiles = async () => [...await caseDocuments(previous), selfUpdateCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# canonic/testrun ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Covers Testrun 0.32.0's \`testrun update\`
command across standard, per-user and configured Windows installations.

- \`testrun update\` downloads and replaces the installed executable and its
  bundled resources outside the project folder, so it asks for review.
- \`testrun update --check\`, \`testrun update --help\` and \`testrun update -h\`
  inspect version or help information without modifying files, so they stay
  Allow. Flags after \`--\` or consumed as option values do not bypass the
  update review.

All host-file checks, program, suite and snapshot settings, published tools and
retained aliases carry forward from [0.3.1](../0.3.1/README.md).

${executablePrefixGuide(['testrun', 'testrun.exe'])}

Regenerate with \`npm run build:pack -- testrun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/self-update.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {
    pack: await buildPack(),
    cases: await caseFiles(),
    guide: guide(),
    commands: JSON.stringify(await buildInventory(), null, 2) + '\n',
  });
}

if (isMain(import.meta.url)) await build();
