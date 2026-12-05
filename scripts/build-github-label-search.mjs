import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubLabelSearchCases } from './github-label-search-cases.mjs';

export const version = '0.11.15';
export const previous = packDirectory('github', '0.11.14');
export const destination = packDirectory('github', version);
export const labelCasesFile = 'cases-10.json';

export async function githubLabelSearchPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const scope = pack.preconditions.find(gate => gate.id === 'cli-scope');
  const labelList = scope.requires_any.find(({arguments: args}) =>
    args?.kind === 'options' && args.prefix[0] === 'label' && args.prefix[1] === 'list');
  // gh passes the label filter as a GraphQL variable on repository.labels.
  // Unlike issue and PR search, this filter cannot select another repository.
  labelList.arguments.values = labelList.arguments.values.map(value =>
    ['--search', '-S'].includes(value.name) ? value.name : value);
  scope.on_unmet.message = scope.on_unmet.message.replace('list --search/-S takes', 'Issue and PR list --search/-S takes');
  return pack;
}

const guide = `# canonic/github ${version}

\`gh label list -R OWNER/REPO --search claim:issue-173 --json name,description\`
can search labels in a listed repository in Loose and Recommended. Label
search accepts text containing punctuation because GitHub CLI sends the
search string as a filter on the chosen repository's labels. Strict asks.
The existing Codex prefix covers this command. Issue and pull request list
searches still use the plain-word check.

See [0.11.14](../0.11.14/README.md) for other decisions.

Generate with \`node scripts/build-github-label-search.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-label-search.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubLabelSearchPack()) + '\n');
  await writeFile(new URL(labelCasesFile, destination), JSON.stringify(githubLabelSearchCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
