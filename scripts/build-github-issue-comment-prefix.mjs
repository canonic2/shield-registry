// GitHub 0.11.17: `gh issue comment N -R OWNER/REPO --body-file FILE` is allowed
// by `issue-pr-change` in Loose and Recommended, but no rule exported a Codex
// prefix for it, so Codex still asked for network access after Shield allowed
// the command (issue #57). `issue-pr-change` covers several subcommands, and a
// Codex prefix must start with its rule's own argument prefix, so a dedicated
// `issue-comment` rule with the same grammar and decision exports
// ['gh', 'issue', 'comment'].
//
// The prefix lets Codex run every allowed `gh issue comment` outside its
// sandbox. The rule is therefore active only with the repository setting, where
// the scope gates refuse unlisted or missing repositories; Shield keeps checking
// the issue number, repository, options and profile for the full command, and
// Strict's Ask keeps the prefix out of `.codex/rules/shield.rules`.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubIssueCommentPrefixCases } from './github-issue-comment-prefix-cases.mjs';

export const version = '0.11.17';
export const previous = packDirectory('github', '0.11.16');
export const destination = packDirectory('github', version);
export const issueCommentRule = 'issue-comment';
export const issueCommentPrefix = ['gh', 'issue', 'comment'];

export async function githubIssueCommentPrefixPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const change = pack.rules.find(rule => rule.id === 'issue-pr-change');
  const conditions = structuredClone(change.conditions);
  conditions.arguments.prefix = ['issue', 'comment'];
  pack.rules.push({
    id: issueCommentRule,
    when: [{var: 'repository', set: true}],
    conditions,
    decision: {...change.decision},
    reason: 'Comment on an issue in a listed repository; review the comment text and any local body file.',
    agents: {codex: {prefixes: [issueCommentPrefix]}},
  });
  return pack;
}

export async function githubIssueCommentPrefixInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'gh').rule_ids.push(issueCommentRule);
  return inventory;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

const guide = `# canonic/github ${version}

With the repository setting, Loose and Recommended export the Codex prefix
\`gh issue comment\`, so Codex runs an allowed comment such as
\`gh issue comment 123 -R OWNER/REPO --body-file comment.md\` without a separate
network prompt. Shield still decides the full command: a listed repository,
one issue number and the listed options are required; unlisted or missing
repositories are refused. Strict asks and exports no prefix. Without the
repository setting, issue comments keep their earlier decision and Codex keeps
asking for network access.

See [0.11.16](../0.11.16/README.md) for other decisions.

Generate with \`node scripts/build-github-issue-comment-prefix.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-issue-comment-prefix.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubIssueCommentPrefixPack()) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await githubIssueCommentPrefixInventory()) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubIssueCommentPrefixCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
