// Baseline 0.21.22: list approved tar archives in pipelines and command lists
// (issue #106).
//
// The listing rules required the archive to be an existing regular file. In a
// pipeline or after another command Shield can't establish that, since the other
// command may change files, so `tar -tvzf acme.tar.gz | head` matched no rule
// and the fallback asked. Listing only reads the archive, and tar itself reports
// a missing file or a folder, so the rules now check the path alone, like `cat`.
//
// `tar --version` also reached the fallback, though it only prints text.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {tarListingCases} from './tar-listing-cases.mjs';

export const version = '0.21.22';
export const previous = packDirectory('baseline', '0.21.21');
export const directory = packDirectory('baseline', version);
export const listingRules = {'archive-tar-list': '-f', 'archive-tar-list-long': '--file'};
export const versionRule = 'archive-tar-version';

export async function tarListingPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const [id, option] of Object.entries(listingRules)) {
    const archive = pack.rules.find(rule => rule.id === id)?.conditions.argument_paths.options[option];
    if (archive?.kind !== 'file') throw Error(`Baseline rule ${id} has no ${option} file check`);
    delete archive.kind;
  }
  const list = pack.rules.findIndex(rule => rule.id === 'archive-tar-list-long');
  pack.rules.splice(list + 1, 0, {
    id: versionRule,
    conditions: {domain: 'argv', executable: structuredClone(pack.rules[list].conditions.executable),
      arguments: {kind: 'exact', values: ['--version']}},
    decision: 'allow',
    reason: 'Print the tar version.',
  });
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Baseline permissions ${version}

Listing a tar archive in an approved folder is allowed in every profile,
including in a pipeline or after another command:

\`\`\`sh
tar -tvzf build/acme.tar.gz | head -40
tar --list --file=build/acme.tar.gz | wc -l
ls -l build/acme.tar.gz && tar -tvzf build/acme.tar.gz
\`\`\`

Earlier versions allowed the listing only on its own. They required proof that
the archive was an existing file, which Shield can't give while another command
in the same request may change files. Listing only reads the archive, so the path
check is enough: archives outside approved folders, in protected folders such as
\`.ssh\`, or linked from outside still ask. Extraction still asks, and options
that run a program are still denied.

\`tar --version\` is allowed in every profile, including for \`gtar\` and
\`bsdtar\`. It only prints the version.

Other behavior follows [0.21.21](../0.21.21/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-listing.test.mjs\`.
`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await tarListingPack()) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(tarListingCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
