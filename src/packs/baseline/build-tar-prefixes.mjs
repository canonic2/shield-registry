// Baseline 0.21.19: hand tar invocations to Shield instead of prompting twice.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {addCodexExecutablePrefixes, executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {completeExecutablePrefixes} from '../shared/executable-prefix-coverage.mjs';

export const version = '0.21.19';
export const previous = packDirectory('baseline', '0.21.18');
export const directory = packDirectory('baseline', version);
export const tarExecutables = ['tar', 'gtar', 'bsdtar'];

export async function baselineTarPrefixesPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  addCodexExecutablePrefixes(pack, [...pack.codex_executable_prefixes.map(([name]) => name), ...tarExecutables]);
  return completeExecutablePrefixes(pack, JSON.parse(await readFile(new URL('commands.json', previous))));
}

export async function build() {
  const pack = await baselineTarPrefixesPack();
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', directory), `# Baseline permissions ${version}

## Codex CLI requests

Codex hands \`tar\`, \`gtar\` and \`bsdtar\` requests to Shield. This removes Codex's separate prompt for
commands Shield already allows. All policy rules and decisions are unchanged.

The same handoff covers the other declared Baseline CLI tools, including file
readers, archive/compression tools, process inspection and reviewed command
runners. The extended prefix format includes literal names such as \`:\` and \`[\`.

These are basename prefixes. Explicit \`/bin/\` and \`/usr/bin/\` spellings retain
their existing Codex host approval behavior.

Creating an archive still checks every input against approved read folders and
the archive against approved write folders. For example, this can run when
the named paths are approved:

\`\`\`sh
tar -czf /private/tmp/acme-tests.tgz --exclude '.env*' tests/first.rs tests/second.rs
\`\`\`

Extraction still asks. Program-execution options, remote archives and paths
outside the approved roots retain their existing decisions. Exclude patterns
do not waive checks on a selected input tree.

${executablePrefixGuide(pack.codex_executable_prefixes.map(([name]) => name))}

Requires Shield \`${pack.engines.shield}\` with \`codex-executable-prefixes-v2\`.
Other behavior follows [0.21.18](../0.21.18/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-prefixes.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
