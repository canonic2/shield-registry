// GitHub 0.11.24 exports the Codex prefix `gh api` from repository-rest-read-0,
// so with the repository setting Codex stops asking for network access on the
// `gh api` calls Shield allows.
//
// A Codex prefix is literal, so no narrower prefix can cover varying endpoints.
// Under it, Codex runs every `gh api` call outside its sandbox; Shield still
// decides each full command and refuses the `gh api` forms it asks about
// (merges, destructive mutations, review submissions, branch deletion and other
// endpoints) with a one-time approval route instead of a Codex prompt. Shield
// cannot attach a prefix to graphql-read-0, whose GraphQL predicates a prefix
// can't represent, so the REST read rule exports it; it allows in every profile
// and is active only with the repository setting, like the write prefixes in
// 0.11.23. No Shield decision changes.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubApiPrefixCases } from './github-api-prefix-cases.mjs';

export const version = '0.11.24';
export const previous = packDirectory('github', '0.11.23');
export const destination = packDirectory('github', version);
export const ruleId = 'repository-rest-read-0';
export const prefix = ['gh', 'api'];

export async function githubApiPrefixPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const rule = pack.rules.find(entry => entry.id === ruleId);
  if (!rule || rule.agents) throw Error(`${ruleId} changed`);
  rule.agents = {codex: {prefixes: [prefix]}};
  return pack;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

export const guide = `# canonic/github ${version}

Codex runs a command outside its sandbox without asking when it starts with a
prefix that an allowing Shield rule exports. With the repository setting, this
release adds the prefix \`gh api\`, so Codex no longer asks for network access on
the \`gh api\` calls Shield allows: repository REST reads, job logs, GraphQL
queries and routine mutations.

A Codex prefix is literal, so it covers every \`gh api\` call. Shield still
decides each full command, and no decision changes. In Codex, a covered command
can't be asked about: the \`gh api\` forms Shield asks about (merges, destructive
mutations, review submissions, branch deletion and other endpoints) are refused
instead, and the agent can request a one-time approval.

See [0.11.23](../0.11.23/README.md) for the other Codex prefixes and
[0.11.22](../0.11.22/README.md) for other decisions.

Generate with \`node scripts/build-github-api-prefix.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-api-prefix.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubApiPrefixPack()) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubApiPrefixCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
