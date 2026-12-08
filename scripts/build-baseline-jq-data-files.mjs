import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {jqDataFileCases} from './baseline-jq-data-file-cases.mjs';
import {shieldProposalReplacementCases} from './baseline-shield-cases.mjs';
import {caseFileNames} from './fixture-files.mjs';

export const version = '0.21.14';
export const previous = new URL('../packs/canonic/baseline/0.21.13/', import.meta.url);
export const destination = new URL(`../packs/canonic/baseline/${version}/`, import.meta.url);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

export async function jqDataFileRelease() {
  const pack = await read('pack.yml');
  pack.version = version;
  // The jq data-file model landed after the published Shield 0.77.2 build.
  pack.engines.shield = '>=0.77.3, <1.0.0';
  const review = pack.rules.find(rule => rule.id === 'jq-load-or-read-environment');
  const flags = ['--slurpfile', '--rawfile'];
  review.conditions.arguments.any_of = review.conditions.arguments.any_of.filter(value => !flags.includes(value));

  const retained = await read('cases.json');
  retained.cases.find(row => row.name === 'jq-slurp-file-recommended').expected = 'allow';
  return {'pack.yml': pack, 'cases.json': retained};
}

export const guide = `# Baseline permissions ${version}

Shield can allow jq's \`--slurpfile NAME FILE\` and \`--rawfile NAME FILE\` in
every profile when it verifies the inline filter and every input path. The
same read roots and credential-folder exclusions apply to binding files and
positional inputs. Unverified inputs are refused with jq-specific guidance.
Loading a jq program file, loading modules or reading the environment keeps
its approval requirement.

On Shield 0.78.0, \`policy_propose\` can name a pending proposal with
\`supersedes_proposal_id\`. Preparing or reviewing a replacement keeps its
existing permission on a verified Shield connection. Applying it still
requires approval in every profile.

This release requires Shield 0.77.3 or later within the 0.x series. Shield
0.77.2 and older continue to use a compatible Baseline release.

See [Baseline 0.21.13](../0.21.13/README.md) for the preceding release.

Generate with \`node scripts/build-baseline-jq-data-files.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield scripts/baseline-jq-data-files.test.mjs\`
using a Shield build that includes
[jq data-file modeling](https://github.com/canonic2/canonic/pull/501).

Licensed under MIT.
`;

export async function fixtureName(offset = 1) {
  return `cases-${(await caseFileNames(previous)).length + offset}.json`;
}

export async function build() {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...(await caseFileNames(previous)).slice(1)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  const documents = await jqDataFileRelease();
  documents[await fixtureName()] = jqDataFileCases();
  documents[await fixtureName(2)] = shieldProposalReplacementCases();
  for (const [name, document] of Object.entries(documents)) {
    await writeFile(new URL(name, destination), JSON.stringify(document, null, name === 'pack.yml' ? 0 : 2) + '\n');
  }
  await writeFile(new URL('README.md', destination), guide);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) await build();
