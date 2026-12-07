// GitHub 0.11.21: 0.11.10 added `deleteLabel` to `graphql-mutation-destructive`,
// whose reason still read "Delete a comment ..." (issue #64). The person
// approving a label deletion read that a comment would be deleted.
//
// `deleteLabel` moves to its own rule, `graphql-mutation-delete-label`, with
// the same selection grammar and decisions and a reason that names the label.
// All mutation rules share one selection grammar, and a mixed operation takes
// the strictest rule it matches, so no decision changes. A comment and label
// deletion together match both rules and get both reasons.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubDeleteLabelReasonCases } from './github-delete-label-reason-cases.mjs';

export const version = '0.11.21';
export const previous = packDirectory('github', '0.11.20');
export const destination = packDirectory('github', version);
export const commentRule = 'graphql-mutation-destructive';
export const labelRule = 'graphql-mutation-delete-label';
export const labelReason = 'Delete a repository label, removing it from every issue and pull request, through a ' +
  'reviewed GraphQL mutation; review the target and consequences.';

export async function githubDeleteLabelReasonPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const index = pack.rules.findIndex(rule => rule.id === commentRule);
  const comments = pack.rules[index];
  if (!comments.reason.startsWith('Delete a comment')) throw Error(`${commentRule} reason changed`);
  const label = structuredClone(comments);
  label.id = labelRule;
  label.conditions.graphql.root_fields = ['deleteLabel'];
  label.reason = labelReason;
  comments.conditions.graphql.root_fields = comments.conditions.graphql.root_fields.filter(field => field !== 'deleteLabel');
  if (comments.conditions.graphql.root_fields.length !== 2) throw Error('Unexpected destructive root fields');
  pack.rules.splice(index + 1, 0, label);
  return pack;
}

export async function githubDeleteLabelReasonInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  let added = 0;
  for (const command of inventory.commands) {
    const at = command.rule_ids.indexOf(commentRule);
    if (at >= 0) { command.rule_ids.splice(at + 1, 0, labelRule); added++; }
  }
  if (!added) throw Error(`${commentRule} is not in the inventory`);
  return inventory;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

const guide = `# canonic/github ${version}

The GraphQL \`deleteLabel\` mutation through \`gh api graphql\` now has its own
rule, \`${labelRule}\`, whose reason names the action:

> ${labelReason}

Before, it shared \`${commentRule}\` with the comment deletions, and the
approval described it as deleting a comment. The decisions don't change: Loose
and Recommended ask, Strict denies, and the repository setting's unverified
target review still applies.

See [0.11.20](../0.11.20/README.md) for other decisions.

Generate with \`node scripts/build-github-delete-label-reason.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-delete-label-reason.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubDeleteLabelReasonPack()) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await githubDeleteLabelReasonInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubDeleteLabelReasonCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
