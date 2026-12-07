// GitHub 0.11.19: `gh issue list -R OWNER/REPO --search "required check could
// not be completed" --jq …` was refused by `cli-scope` (issue #60). The list
// branch's plain-word check rejected the words or, and and not in any letter
// case, while the pack's guidance and its token branch treat only uppercase
// AND, OR and NOT as operators; the token branch, which fails on a quoted --jq
// expression, let the same search through without --jq.
//
// NOT and AND can only narrow a search, so their lowercase spellings are now
// plain words and only uppercase AND and NOT are refused. OR could widen a
// search beyond the listed repository that gh adds, and whether GitHub treats a
// lowercase or as an operator was not verified, so or stays refused in every
// letter case in this branch.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubSearchWordCases } from './github-search-word-cases.mjs';

export const version = '0.11.19';
export const previous = packDirectory('github', '0.11.18');
export const destination = packDirectory('github', version);

const letter = '[^\\s:()"]';
const except = chars => `[^${chars}\\s:()"]`;
// One search word: anything without whitespace, a colon, parentheses or a quote,
// except `or` in any case and exactly `AND` or `NOT`.
export const searchWord = [
  `${letter}{4,}`,
  letter,
  `${except('Oo')}${letter}`, `[Oo]${except('Rr')}`,
  `${except('AN')}${letter}{2}`, `A${except('N')}${letter}`, `AN${except('D')}`,
  `N${except('O')}${letter}`, `NO${except('T')}`,
].join('|');
export const searchWords = `\\s*(?:${searchWord})(?:\\s+(?:${searchWord}))*\\s*`;

const oldGuidance = 'without qualifiers like repo:, uppercase OR, AND or NOT, parentheses or quotes';
const newGuidance = 'without qualifiers like repo:, the word or in any case, uppercase AND or NOT, parentheses or quotes';

export async function githubSearchWordPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const scope = pack.preconditions.find(entry => entry.id === 'cli-scope');
  const list = scope.requires_any.find(({arguments: args}) =>
    args?.kind === 'options' && args.prefix[1] === 'list' && args.prefix[0]?.one_of?.includes('issue'));
  for (const value of list.arguments.values)
    if (['--search', '-S'].includes(value.name)) value.match = {regex: searchWords};
  if (!scope.on_unmet.message.includes(oldGuidance)) throw Error('cli-scope guidance changed');
  scope.on_unmet.message = scope.on_unmet.message.replace(oldGuidance, newGuidance);
  return pack;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

const guide = `# canonic/github ${version}

\`gh issue list\` and \`gh pr list\` with a listed repository accept lowercase
\`not\` and \`and\` as ordinary words in \`--search\`/\`-S\`, whatever other listed
options accompany them, so
\`gh issue list -R OWNER/REPO --search "required check could not be completed" --jq '.[].title'\`
takes the decision of other plain-word searches. Uppercase \`AND\` and \`NOT\`
are still refused there, as are qualifiers such as \`repo:\`, parentheses and
quotes. The word \`or\` stays refused in every letter case, because an \`OR\` can
widen a search beyond the listed repository.

See [0.11.18](../0.11.18/README.md) for other decisions.

Generate with \`node scripts/build-github-search-words.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-search-words.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubSearchWordPack()) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubSearchWordCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
