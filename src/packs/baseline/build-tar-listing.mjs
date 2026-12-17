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
//
// The release is in pack format 2 for Shield 0.87.0: each rule keeps its
// Recommended decision and the fixtures keep their Recommended cases. Rules
// Shield recognizes by content keep their content apart from the decision.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, conversionText, writeRelease} from '../shared/build-format-2.mjs';
import {format2CaseFiles, format2Pack} from '../shared/pack-format-2.mjs';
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
  return format2Pack(pack);
}

/** The retained fixtures and the new cases, in format 2. */
export const caseFiles = async () => format2CaseFiles([...await caseDocuments(previous), tarListingCases]);

export const guide = pack => `# Baseline permissions ${version}

${conversionText(pack)}
Listing a tar archive in an approved folder is allowed, including in a
pipeline or after another command:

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

\`tar --version\` is allowed, including for \`gtar\` and \`bsdtar\`. It only
prints the version.

Other behavior follows [0.21.21](../0.21.21/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-listing.test.mjs\`.
`;

export async function build() {
  const pack = await tarListingPack();
  await writeRelease(directory, previous, {pack, cases: await caseFiles(), guide: guide(pack)});
}

if (isMain(import.meta.url)) await build();
