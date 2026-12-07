// GitHub 0.11.18: `gh issue view N -R OWNER/REPO --json body --jq
// '"\(.title)\n\(.body[0:1500])"'` was refused by `cli-view-scope` (issue #59).
// The gate's option branches for `issue|pr view` and `pr diff|checks` did not
// declare `-q`/`--jq`/`-t`/`--template`, so an output expression only passed
// through the branch that checks every token for selectors naming another
// repository. A whitespace-free expression with a colon, such as a slice inside
// an interpolation, looks like an `owner:branch` selector there and failed.
//
// The two option branches now declare the expression options as values, as the
// pull request URL branch and the list gates already do. Expressions are parsed
// as option values, never as selectors; `cli-output-expression` still reviews
// expressions that can read the environment, and operands keep their checks.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';
import { githubViewExpressionCases } from './github-view-expression-cases.mjs';

export const version = '0.11.18';
export const previous = packDirectory('github', '0.11.17');
export const destination = packDirectory('github', version);
export const expressionOptions = ['-q', '--jq', '-t', '--template'];
// The option branches of cli-view-scope: issue/pr view and pr diff/checks.
export const expressionBranches = [0, 1];

export async function githubViewExpressionPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const gate = pack.preconditions.find(entry => entry.id === 'cli-view-scope');
  for (const index of expressionBranches) {
    const args = gate.requires_any[index].arguments;
    const repository = args.values.findIndex(value => value.name === '-R');
    args.values.splice(repository, 0, ...expressionOptions);
  }
  return pack;
}

// Retained fixtures whose expectation changes. `gh -R acme/web pr view 12 --json
// url --jq .url` was refused only because the gate's option branch did not list
// `--jq`. With it listed, the leading `-R` names a listed repository and the
// gate has nothing to refuse. `issue-pr-view` accepts a leading -R but lists no
// expression option, and `read-options`, which covers expressions, accepts no
// leading option, so the request falls to the unmatched Ask.
export const changedRetainedCases = {
  'scoped-leading-repository-jq-loose': 'ask',
  'scoped-leading-repository-jq-recommended': 'ask',
  'scoped-leading-repository-jq-strict': 'ask',
};

export async function retainedCaseFiles() {
  return Promise.all((await caseFileNames(previous)).map(async name => {
    const document = JSON.parse(await readFile(new URL(name, previous)));
    const changed = document.cases.some(row => row.name in changedRetainedCases);
    if (!changed) return [name, null];
    return [name, {...document, cases: document.cases.map(row =>
      row.name in changedRetainedCases ? {...row, expected: changedRetainedCases[row.name]} : row)}];
  }));
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

const guide = `# canonic/github ${version}

\`gh issue view\`, \`gh pr view\` and \`gh pr checks\` with a listed repository
accept any \`--jq\`/\`-q\` or \`--template\`/\`-t\` expression as an option value, so
a slice inside an interpolation, as in
\`gh issue view 22 -R OWNER/REPO --json title,body --jq '"\\(.title)\\n\\(.body[0:1500])"'\`,
takes the same decision as the expression without the slice: Loose and
Recommended allow, Strict asks. Expressions that read the environment through
\`env\`, \`$ENV\`, \`include\` or \`import\` still ask, and an operand naming another
repository, a URL or \`owner:branch\` is still refused.

A view with a leading \`-R\` before the subcommand and an expression, as in
\`gh -R OWNER/REPO pr view 12 --json url --jq .url\`, now asks instead of being
refused: the repository is listed, but no read rule covers an expression with
a leading \`-R\`. Put \`-R\` after the subcommand to read without review.

See [0.11.17](../0.11.17/README.md) for other decisions.

Generate with \`node scripts/build-github-view-expressions.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield scripts/github-view-expressions.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', 'commands.json']) await copyFile(new URL(name, previous), new URL(name, destination));
  // Unchanged fixture files keep their bytes; a changed one is rewritten in the
  // indented layout the earlier GitHub fixtures use.
  for (const [name, document] of await retainedCaseFiles()) {
    if (document) await writeFile(new URL(name, destination), JSON.stringify(document, null, 2) + '\n');
    else await copyFile(new URL(name, previous), new URL(name, destination));
  }
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await githubViewExpressionPack()) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(githubViewExpressionCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
