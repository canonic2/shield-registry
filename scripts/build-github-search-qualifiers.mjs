// GitHub 0.11.20: with the repository setting, `gh issue list --search` and
// `gh pr list --search` refused every qualifier (issue #62), including ones that
// cannot select another repository, such as `label:P0,P1`, `327 in:body` or
// `Hub in:title`. gh adds `repo:OWNER/REPO` for the -R repository and GitHub
// ANDs the terms, so a qualifier that filters issue or pull request attributes
// can only narrow the results; only OR, which stays refused, could widen them.
//
// A reviewed list of such qualifiers is now accepted beside plain words: their
// names are lowercase literals, an optional `-` negates them, and values contain
// no whitespace, colon, parentheses or quotes. Qualifiers that select a
// repository or owner (`repo:`, `org:`, `user:`, `owner:`), any other or
// capitalized name, quoted values, OR, uppercase AND and NOT and grouping keep
// their refusal.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { searchWord, searchWords } from './build-github-search-words.mjs';
import { githubSearchQualifierCases } from './github-search-qualifier-cases.mjs';

export const version = '0.11.20';
export const previous = packDirectory('github', '0.11.19');
export const destination = packDirectory('github', version);

const value = '[^\\s:()"]+';
const list = names => `(?:${names.join('|')})(?:,(?:${names.join('|')}))*`;
// Qualifiers that filter attributes of the listed repository's issues and pull
// requests, with free values: labels, people, milestones and dates.
export const freeQualifiers = ['label', 'author', 'assignee', 'mentions', 'commenter', 'involves',
  'reviewed-by', 'review-requested', 'milestone', 'created', 'updated', 'closed', 'merged', 'comments', 'reactions'];
// Qualifiers with a fixed set of values.
export const fixedQualifiers = {
  in: ['title', 'body', 'comments'],
  is: ['open', 'closed', 'merged', 'unmerged', 'draft', 'locked', 'unlocked', 'issue', 'pr'],
  state: ['open', 'closed'],
  no: ['label', 'assignee', 'milestone', 'project'],
  draft: ['true', 'false'],
  review: ['none', 'required', 'approved', 'changes_requested'],
};
export const searchQualifier = `-?(?:(?:${freeQualifiers.join('|')}):${value}|${Object.entries(fixedQualifiers)
  .map(([name, values]) => `${name}:${list(values)}`).join('|')})`;
const term = `${searchWord}|${searchQualifier}`;
export const searchTerms = `\\s*(?:${term})(?:\\s+(?:${term}))*\\s*`;

const oldGuidance = 'without qualifiers like repo:, the word or in any case, uppercase AND or NOT, parentheses or quotes';
// Guidance messages are limited to 512 characters.
const newGuidance = 'with filters like label: or in:body, not repo:, org:, user:, owner:, any-case or, uppercase AND/NOT, parentheses or quotes';

export async function githubSearchQualifierPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const scope = pack.preconditions.find(entry => entry.id === 'cli-scope');
  let replaced = 0;
  for (const branch of scope.requires_any)
    for (const option of branch.arguments?.values ?? [])
      if (option.match?.regex === searchWords) { option.match = {regex: searchTerms}; replaced++; }
  if (replaced !== 2) throw Error(`Expected two search values, found ${replaced}`);
  if (!scope.on_unmet.message.includes(oldGuidance)) throw Error('cli-scope guidance changed');
  scope.on_unmet.message = scope.on_unmet.message.replace(oldGuidance, newGuidance);
  if (scope.on_unmet.message.length > 512) throw Error(`cli-scope guidance is ${scope.on_unmet.message.length} characters`);
  return pack;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

const guide = `# canonic/github ${version}

With the repository setting, \`gh issue list\` and \`gh pr list\` accept search
qualifiers that only filter the listed repository's issues and pull requests,
so these take the decision of other scoped list searches:

\`\`\`sh
gh issue list -R OWNER/REPO --state open --search "label:P0,P1" --json number,title
gh pr list -R OWNER/REPO --state all --search "327 in:body" --json number,title,state
gh issue list -R OWNER/REPO --search "Hub in:title -label:wontfix" --json number,title
\`\`\`

Accepted, each optionally negated with \`-\`: \`label:\`, \`author:\`, \`assignee:\`,
\`mentions:\`, \`commenter:\`, \`involves:\`, \`reviewed-by:\`, \`review-requested:\`,
\`milestone:\`, \`created:\`, \`updated:\`, \`closed:\`, \`merged:\`, \`comments:\` and
\`reactions:\` with a value, plus \`in:title|body|comments\`,
\`is:open|closed|merged|unmerged|draft|locked|unlocked|issue|pr\`,
\`state:open|closed\`, \`no:label|assignee|milestone|project\`, \`draft:true|false\`
and \`review:none|required|approved|changes_requested\`. Names are lowercase and
values contain no whitespace, colon, parentheses or quotes, so a multi-word
label still needs \`--label\`.

\`repo:\`, \`org:\`, \`user:\`, \`owner:\` and any other qualifier, quoted values,
\`or\` in any case, uppercase \`AND\` and \`NOT\` and parentheses are still refused.

See [0.11.19](../0.11.19/README.md) for other decisions.

Generate with \`node scripts/build-github-search-qualifiers.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-search-qualifiers.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubSearchQualifierPack()) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubSearchQualifierCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
