// GitHub 0.11.16: two REST writes to a listed repository fell to the generic
// `review-api` rule, whose reason ("Review API access, credentials, extensions
// or configuration explicitly") names none of their effects (issue #54):
//
// - `gh api repos/O/R/pulls/N/reviews --method POST --input review.json`
//   submits a public pull request review, the only route for inline comments;
// - `gh api -X DELETE repos/O/R/git/refs/heads/BRANCH` deletes a branch and
//   closes any open pull request that uses it.
//
// Both keep their Ask in every profile. Dedicated rules, scoped by the
// repository setting, match only these endpoints and methods with the
// options a plain REST read already accepts plus the request body, so the
// approval names the effect. The scope and path gates still confine the
// repository and refuse traversal and placeholders. Anything else, including
// custom headers, previews or another host, keeps the generic review.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubRestWriteReasonCases } from './github-rest-write-reason-cases.mjs';

export const version = '0.11.16';
export const previous = packDirectory('github', '0.11.15');
export const destination = packDirectory('github', version);
export const restWriteCasesFile = 'cases-11.json';

const always = {loose: 'ask', recommended: 'ask', strict: 'ask'};
// Path segments as the path gate admits them; it refuses the rest.
const segment = '[^/\\s]+';
export const reviewEndpoint = `repos/${segment}/${segment}/pulls/[1-9][0-9]*/reviews`;
export const branchEndpoint = `repos/${segment}/${segment}/git/refs/heads/[^\\s]+`;

export const restWriteReasons = {
  'repository-pull-review-submit': 'Submit a public review on a pull request in a listed repository; '
    + 'check the verdict (event), body and inline comments in the request before approving. '
    + 'GitHub notifies the author and reviewers.',
  'repository-branch-delete': 'Delete a branch in a listed repository; '
    + 'deleting a branch closes any open pull request that uses it as its head.',
};

function restWrite(pack, id, endpoint, method, body) {
  const read = pack.rules.find(rule => rule.id === 'repository-rest-read-0');
  const readArgs = read.conditions.arguments;
  const expressions = readArgs.values.filter(value => ['-q', '--jq', '-t', '--template'].includes(value.name));
  const methods = ['-X', '--method'].map(name => ({name, match: method}));
  const bodies = body ? ['--input', '-f', '--raw-field', '-F', '--field'] : [];
  return {
    id,
    when: structuredClone(read.when),
    conditions: {
      domain: 'argv',
      executable: structuredClone(read.conditions.executable),
      arguments: {
        kind: 'options', prefix: ['api'],
        flags: ['-i', '--include', '--silent', '--verbose'],
        values: [...methods, ...bodies, ...structuredClone(expressions), {name: '--hostname', match: 'github.com'}],
        operands: {match: {regex: endpoint}, min: 1, max: 1},
        // gh sends POST when a body option is present without a method.
        require_any: body ? [...methods.map(({name}) => name), ...bodies] : methods.map(({name}) => name),
      },
    },
    decision: {...always},
    reason: restWriteReasons[id],
  };
}

export async function githubRestWriteReasonPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.rules.push(
    restWrite(pack, 'repository-pull-review-submit', reviewEndpoint, 'POST', true),
    restWrite(pack, 'repository-branch-delete', branchEndpoint, 'DELETE', false));
  return pack;
}

export async function githubRestWriteReasonInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'gh').rule_ids.push(...Object.keys(restWriteReasons));
  return inventory;
}

const guide = `# canonic/github ${version}

With the repository setting, two REST writes to a listed repository keep their
Ask in every profile but now explain what they do instead of the generic
"Review API access, credentials, extensions or configuration explicitly":

- **Pull request review:** \`gh api repos/OWNER/REPO/pulls/N/reviews --method POST
  --input review.json\` (or \`-f\`/\`-F\` fields) submits a public review with its
  verdict, body and inline comments. \`gh pr review\` cannot carry inline comments,
  so this is the supported route.
- **Branch deletion:** \`gh api -X DELETE repos/OWNER/REPO/git/refs/heads/BRANCH\`
  deletes the branch and closes any open pull request that uses it.

\`--jq\`/\`--template\` expressions follow the plain REST read check, and
\`--hostname\` must be \`github.com\`. Custom headers, previews, other endpoints
and methods, or requests without the repository setting keep the generic review.
The repository scope and literal-path gates apply as before.

See [0.11.15](../0.11.15/README.md) for other decisions.

Generate with \`node scripts/build-github-rest-write-reasons.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-rest-write-reasons.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) {
    await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubRestWriteReasonPack()) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await githubRestWriteReasonInventory()) + '\n');
  await writeFile(new URL(restWriteCasesFile, destination), JSON.stringify(githubRestWriteReasonCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
