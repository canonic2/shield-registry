// Git 0.13.9: decide `--git-dir` values that name a linked worktree's Git file
// like the folder they resolve to.
//
// In a Gate checkout made by Hub, `.gate/repos/public` links to a worktree whose
// `.git` is a Git file, so `git --git-dir=.gate/repos/public/.git log` asked
// through `log-gitfile` for every Git file. Shield 0.83.0 resolves such a file
// when a selection sets `accept: verified_main_checkout`: the file's
// administrative folder must link back to it, and every repository folder Git
// reads through it must pass the same path check, or lie in the Hub-verified
// main checkout outside its Shield files. A Git file pointing anywhere else
// fails the check and keeps the review, so the four `*-gitfile` rules go.
//
// `git diff --no-index --stat` (or `--check`) with `--no-ext-diff
// --no-textconv` now also compares two folders: Git only reads them, so each
// folder's whole tree must stay in the read roots and outside protected paths.
//
// Retained cases naming `.gate/repos/public/.git` run where that path does not
// exist; with nothing to verify they now ask (`missingGateDirectory`).
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {gitFileSelectorCases, withMissingGateDirectory} from './git-file-selector-cases.mjs';

export const version = '0.13.9';
export const previous = packDirectory('git', '0.13.8');
export const candidate = packDirectory('git', version);

export const acceptingRules = ['log-repository-paths', 'ls-tree-repository-paths', 'diff-repository-paths',
  'gate-public-stash-apply'];
export const noIndexMessage = 'For a no-index comparison, use --check or --stat --no-ext-diff --no-textconv with two approved files or folders. To check a new file, use git diff --no-index --check /dev/null FILE.';
export const removedRules =acceptingRules.map(id => `${id.replace(/-repository-paths$/, '')}-gitfile`);

export async function gitFileSelectorsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = '>=0.83.0, <1.0.0';
  pack.capabilities = [...new Set([...pack.capabilities, 'argument-path-git-file-v1'])].sort();
  for (const id of removedRules) {
    if (!pack.rules.some(rule => rule.id === id)) throw Error(`Git rule ${id} is missing`);
  }
  pack.rules = pack.rules.filter(rule => !removedRules.includes(rule.id));
  const gates = pack.preconditions.filter(gate => /^no-index-stat-files-\d+$/.test(gate.id));
  if (gates.length !== 15) throw Error(`Expected 15 no-index gates, found ${gates.length}`);
  for (const gate of gates) {
    const [stat, check] = gate.requires_any;
    for (const [branch, flag] of [[stat, '--stat'], [check, '--check']]) {
      if (branch?.argument_paths?.operands?.kind !== 'file' || !branch.argument_paths.grammar.require_all.includes(flag)) {
        throw Error(`${gate.id} has no ${flag} file branch`);
      }
    }
    // The same two-operand forms, each operand a folder or file whose whole
    // tree stays in the read roots and outside protected paths.
    gate.requires_any.push(...[stat, check].map(branch => {
      const {kind, ...operands} = structuredClone(branch.argument_paths.operands);
      return {argument_paths: {...structuredClone(branch.argument_paths), operands: {...operands, recursive: true}}};
    }));
    gate.on_unmet.message = noIndexMessage;
  }
  for (const id of acceptingRules) {
    const selection = pack.rules.find(rule => rule.id === id)?.requirements?.argument_paths?.options?.['--git-dir'];
    if (!selection || selection.kind || selection.recursive) throw Error(`Git rule ${id} has no plain --git-dir check`);
    selection.accept = 'verified_main_checkout';
  }
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Git permissions ${version}

\`--git-dir\` can name a linked worktree's Git file, as in a Gate checkout,
where \`.gate/repos/public\` links to a worktree:

\`\`\`sh
git --git-dir=.gate/repos/public/.git log -3 --format='%H %an%n%B---'
git --git-dir=/abs/path/to/checkout/.gate/repos/public/.git --work-tree=. diff --stat
\`\`\`

\`log\`, \`ls-tree\`, \`diff\` and the Gate \`stash apply\` form decide these
like a Git folder in the project. Shield follows the Git file to its
administrative folder, which must link back to it, and checks every repository
folder Git reads: each must be inside the project, or in the main checkout Hub
confirms the workspace belongs to, outside \`.shield\` and the other protected
folders. A Git file that points anywhere else keeps its review, as before.

A \`--git-dir\` that does not exist leaves nothing to verify, so these rules
now ask for it. Retained fixtures that name \`.gate/repos/public/.git\` run
where it is missing, and change from Allow to Ask in Loose and Recommended.

A no-index comparison can now name two folders as well as two files:

\`\`\`sh
git diff --no-index --stat --no-ext-diff --no-textconv old/ new/
git diff --no-index --check --no-ext-diff --no-textconv old/ new/
\`\`\`

Git only reads them, so Loose and Recommended allow it when everything under
both folders is in approved folders and outside protected paths such as
\`.git\`, \`.env\` and \`.ssh\`. Without \`--no-ext-diff --no-textconv\`, or
with a folder outside the approved roots, it still asks; Strict asks for every
no-index comparison.

Needs Shield 0.83.0 or later. Other decisions follow [0.13.8](../0.13.8/README.md).

Generate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-file-selectors.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', 'commands.json']) await copyFile(new URL(name, previous), new URL(name, candidate));
  for (const name of await caseFileNames(previous)) {
    const document = withMissingGateDirectory(JSON.parse(await readFile(new URL(name, previous))));
    await writeFile(new URL(name, candidate), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await gitFileSelectorsPack()) + '\n');
  await writeFile(new URL(await casesFile(), candidate),
    JSON.stringify({schema_version: 1, cases: gitFileSelectorCases()}, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
