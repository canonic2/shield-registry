// Baseline 0.21.20: accept every stat option, since stat only reads metadata.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {statOptionCases} from './stat-option-cases.mjs';

export const version = '0.21.20';
export const previous = packDirectory('baseline', '0.21.19');
export const directory = packDirectory('baseline', version);
export const statRule = 'metadata-stat';

export async function baselineStatOptionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // BSD and GNU stat options only select what metadata to print and how, such
  // as BSD's `-t timefmt`. None writes, executes or follows another input.
  pack.rules.find(rule => rule.id === statRule).conditions.arguments.unknown_options = 'skip';
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await baselineStatOptionsPack()) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(statOptionCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), `# Baseline permissions ${version}

\`stat\` accepts every option in every profile, including BSD \`-t\` time
formats and GNU options Baseline didn't list, because no \`stat\` option
writes, runs a program or reads anything beyond file metadata. For example:

\`\`\`sh
stat -f '%N | modified=%Sm | bytes=%z' -t '%Y-%m-%dT%H:%M:%S%z' package.json
stat --terse --file-system .
\`\`\`

Other behavior follows [0.21.19](../0.21.19/README.md).

Regenerate with \`node src/packs/baseline/build-stat-options.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-stat-options.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
