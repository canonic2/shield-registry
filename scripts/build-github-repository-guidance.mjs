import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.11.14';
export const previous = packDirectory('github', '0.11.13');
export const destination = packDirectory('github', version);

export async function githubRepositoryGuidancePack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const repository = pack.preconditions.find(gate => gate.id === 'cli-repository');
  repository.on_unmet.message =
    '-R or --repo must name a repository listed in the GitHub pack’s repository setting. ' +
    'For a listed repository, use the exact OWNER/REPO spelling, including letter case. ' +
    'If the intended repository is missing, add it through a reviewed change to the repository setting before retrying.';
  return pack;
}

const guide = `# canonic/github ${version}

When a repository option is denied, Shield explains that the target must be
listed in the pack's \`repository\` setting. Use the exact letter case of a
listed entry. To access a missing repository, add it through a reviewed change
to that setting. Policy decisions follow [0.11.13](../0.11.13/README.md).

Generate with \`node scripts/build-github-repository-guidance.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-repository-guidance.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubRepositoryGuidancePack()) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
