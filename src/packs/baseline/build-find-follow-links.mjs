// Baseline 0.21.20: list through links with find without asking.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {findFollowLinkCases} from './find-follow-link-cases.mjs';

export const version = '0.21.20';
export const previous = packDirectory('baseline', '0.21.19');
export const directory = packDirectory('baseline', version);
// Shield 0.86.0 checks link-following find walks as listings.
export const shield = '>=0.86.0, <1.0.0';
// Link options list more names but read no contents, so they leave the action review.
export const linkTokens = ['-follow', {regex: '-[EPXdsx]*[HL][EHLPXdsx]*'}];

export async function baselineFindFollowLinksPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines = {...pack.engines, shield};
  const rule = pack.rules.find(candidate => candidate.id === 'review-find-actions');
  const linked = new Set(linkTokens.map(token => JSON.stringify(token)));
  rule.conditions.arguments.any_of = rule.conditions.arguments.any_of.filter(token => !linked.has(JSON.stringify(token)));
  rule.guidance.message = 'find actions run commands or delete or write files, so they need approval; listing and reading do not.';
  return pack;
}

export async function newCaseFile() {
  const previousFiles = await caseFileNames(previous);
  return `cases-${previousFiles.length + 1}.json`;
}

export async function build() {
  const pack = await baselineFindFollowLinksPack();
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL(await newCaseFile(), directory),
    JSON.stringify({schema_version: 1, cases: findFollowLinkCases()}, null, 2) + '\n');
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('README.md', directory), `# Baseline permissions ${version}

## Listing through links

\`find -L\`, \`find -H\` and \`find ... -follow\` list files the same way as a
plain \`find\`, without asking. Following a link prints more names but reads no
file contents, so these walks no longer count as find actions. For example,
this lists the keep-rule files that packages ship, including packages that a
package manager links into place:

\`\`\`sh
find node_modules -maxdepth 4 -name '*.pro' -follow
\`\`\`

Each start folder is still checked against the approved read folders and
credential exclusions. \`-exec\`, \`-execdir\`, \`-ok\`, \`-okdir\`, \`-delete\`,
\`-fls\` and \`-fprint\` still ask, and reference-file tests such as \`-newer\`
keep their decision.

Requires Shield \`${shield}\`.
Other behavior follows [0.21.19](../0.21.19/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-follow-links.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
