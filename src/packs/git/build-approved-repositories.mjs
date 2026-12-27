// Git 0.15.1: decide `--git-dir` in every approved folder, for issue #129.
//
// Shield reads `git --git-dir=DIR archive` as a plain `git archive` when DIR is
// the repository of the working folder. It can't confirm that for a linked
// worktree of another checkout, so after `cd` to a sibling worktree no rule
// matched and Baseline asked. `git -C` was allowed there.
//
// `archive` gets the check that `log`, `ls-tree` and `diff` have for a selected
// repository, and all four accept approved folders instead of only the project.
// Shield follows a worktree's Git file and checks each folder Git reads.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const previous = packDirectory('git', '0.15.0');
export const version = '0.15.1';
export const directory = packDirectory('git', version);
export const settings = {};

const [log, archive] = ['log-repository-paths', 'archive-repository-paths'];
export const changedRules = [log, 'ls-tree-repository-paths', 'diff-repository-paths'];
export const addedRules = [archive];
export const changedGates = [];
export const addedGates = [];

const message = 'Use a repository in the project or another approved folder, outside protected settings, or ask for approval.';

/** Accept every approved folder where the rule accepted only the project. */
function approveFolders(rule) {
  rule.conditions.cwd.within.root = 'write';
  for (const {path} of Object.values(rule.requirements.argument_paths.options)) {
    path.within.root = 'read';
    for (const entry of path.exclude) entry.root = 'read';
  }
  rule.reason = rule.reason.replace('inside the project', 'inside approved folders');
  rule.on_unmet.message = message;
}

/** The repository check of `log`, with the output check of a plain `archive`. */
function archiveRule(pack) {
  const {conditions, requirements, on_unmet} = structuredClone(findEntry(pack.rules, log));
  const [{argument_paths: plain}] = structuredClone(findEntry(pack.preconditions, 'archive-output-scope-0').requires_any);
  const {require_any, ...grammar} = plain.grammar;
  const args = {...grammar, leading: conditions.arguments.leading, long_abbreviations: true, require_any: conditions.arguments.require_any};
  return {id: archive, decision: 'allow', reason: 'Archive committed files from a repository inside approved folders.',
    conditions: {...conditions, arguments: args},
    requirements: {argument_paths: {grammar: structuredClone(args),
      options: {...requirements.argument_paths.options, ...plain.options}}},
    on_unmet: {...on_unmet, message: 'Use a repository in an approved folder, and write the archive inside the project or a temporary folder, outside .git and Shield state.'}};
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of changedRules) approveFolders(findEntry(pack.rules, id));
  pack.rules.push(archiveRule(pack));
  return pack;
}

// Fixtures approve only the registry checkout. After `-C`, Shield keeps
// `--git-dir` as written, so these reach the rule as a sibling worktree does.
const chdir = '-C scripts --git-dir=../.git';
const rows = [
  ['output', `git ${chdir} archive -o ../build/acme.tar HEAD docs`, 'allow'],
  ['output-long', `git ${chdir} --work-tree=.. archive --format=tar.gz --output=../build/acme.tar.gz HEAD -- docs`, 'allow'],
  ['prefix', `git ${chdir} archive --prefix=acme/ -o ../build/acme.zip HEAD`, 'allow'],
  ['stdout', `git ${chdir} archive HEAD docs`, 'allow'],
  ['separate', 'git -C scripts --git-dir ../.git --no-pager archive -o acme.tar HEAD', 'allow'],
  ['in-place', 'git --git-dir=.git archive -o build/acme.tar HEAD docs', 'allow'],
  ['output-outside', `git ${chdir} archive -o ../../acme.tar HEAD`, 'ask'],
  ['output-absolute', `git ${chdir} archive --output=/outside/acme.tar HEAD`, 'ask'],
  ['output-abbreviated', `git ${chdir} archive --outp=/outside/acme.tar HEAD`, 'ask'],
  ['output-git', `git ${chdir} archive -o ../.git/acme.tar HEAD`, 'ask'],
  ['output-shield', `git ${chdir} archive -o ../.shield/acme.tar HEAD`, 'ask'],
  ['repository-outside', 'git --git-dir=/outside/acme/.git archive -o build/acme.tar HEAD', 'ask'],
  ['repository-climbing', 'git -C scripts --git-dir=../../acme/.git archive -o acme.tar HEAD', 'ask'],
  ['repository-protected', 'git --git-dir=.shield archive -o build/acme.tar HEAD', 'ask'],
  ['work-tree-outside', `git ${chdir} --work-tree=/outside/acme archive -o acme.tar HEAD`, 'ask'],
  ['repeated', 'git --git-dir=/outside/acme/.git --git-dir=.git archive -o build/acme.tar HEAD', 'ask'],
  // These read another file, contact a server or run a program there.
  ['extra-file', `git ${chdir} archive --add-file=/outside/acme.txt -o acme.tar HEAD`, 'ask'],
  ['remote', `git ${chdir} archive --remote=origin -o acme.tar HEAD`, 'ask'],
  ['remote-abbreviated', `git ${chdir} archive --remo=origin -o acme.tar HEAD`, 'ask'],
  ['remote-program', `git ${chdir} archive --remote=origin --exec=/outside/acme -o acme.tar HEAD`, 'ask'],
  ['configuration', `git ${chdir} -c tar.acme.command=touch archive -o acme.tar HEAD`, 'ask'],
  ['log', `git ${chdir} log --oneline`, 'allow'],
  ['log-outside', 'git --git-dir=/outside/acme/.git log --oneline', 'ask'],
];
/** Independent expected decisions, run from the registry's root. */
export const cases = {schema_version: 2, cases: [
  ...bothForms(rows).map(([name, request, expected]) => ({name: `archive-repository-${name}`, ...request, expected})),
  ...[
    ['after-cd', 'cd docs && git --git-dir=../.git archive -o ../build/acme.tar HEAD docs', 'allow'],
    ['after-cd-outside', 'cd /outside/acme && git --git-dir=.git archive -o acme.tar HEAD', 'ask'],
  ].map(([name, source, expected]) => ({name: `archive-repository-${name}`, ...shell(source), expected})),
]};
export const nowAllowed = [];
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Git permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

\`git --git-dir=REPOSITORY\` with \`archive\`, \`log\`, \`ls-tree\` or \`diff\` no
longer asks in another approved folder, such as a sibling worktree of the
project:

\`\`\`sh
cd ../acme-feature && git --git-dir=.gate/repos/app/.git archive -o /tmp/acme/source.tar HEAD packages/app
cd ../acme-feature && git --git-dir=.gate/repos/app/.git log --oneline
\`\`\`

0.15.0 allowed these only in the project, and \`git -C REPOSITORY\` in both. For
a linked worktree, Shield also checks the repository its Git file names.

These still ask:

- a repository, work tree or working folder outside the approved ones, or in
  protected settings such as \`.shield\` or \`.ssh\`;
- an archive written outside the approved folders, in \`.git\` or in Shield's own
  files;
- \`archive\` with \`--remote\`, \`--exec\` or \`--add-file\`, and \`log\` or \`diff\`
  with an external program or an output file.

Other commands with \`--git-dir\`, such as \`status\`, still ask in a linked
worktree outside the project. Use \`git -C FOLDER status\` there.

Everything else follows [0.15.0](../0.15.0/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-approved-repositories.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
