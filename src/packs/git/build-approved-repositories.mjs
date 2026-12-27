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
//
// For issue #134, `git diff --no-index` may print the whole patch of two files.
// The gates asked for `--stat` or `--check`, although Baseline allows `cat` and
// `diff` on the same files.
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
export const changedGates = Array.from({length: 15}, (_, index) => `no-index-stat-files-${index}`);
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

// Options that only shape the printed patch. The two that keep Git from running
// a program are required, so --ext-diff and --textconv ask, also beside them.
const comparison = ['--no-index', '--no-ext-diff', '--no-textconv'];
const patchFlags = ['-p', '-u', '--patch', '--raw', '--numstat', '--shortstat', '--summary', '--name-only', '--name-status', '--no-color',
  '-a', '--text', '-b', '-w', '--ignore-space-at-eol', '--ignore-space-change', '--ignore-all-space', '--ignore-blank-lines', '--ignore-cr-at-eol',
  '--minimal', '--patience', '--histogram', '--full-index', '--no-prefix', '--no-renames', '--exit-code', '--quiet'];
const noIndexMessage = 'For a no-index comparison, name two approved files and add --no-ext-diff --no-textconv. With --stat as well, or with --check, approved folders also work. To check a new file, use git diff --no-index --check /dev/null FILE.';

function allowPatches(gate) {
  const [{argument_paths: {grammar, operands}}] = gate.requires_any;
  if (operands.kind !== 'file' || !grammar.require_all.includes('--stat')) throw Error(`${gate.id} changed`);
  gate.requires_any.push(structuredClone({argument_paths: {operands, grammar: {...grammar, flags: [...comparison, ...patchFlags],
    values: [{name: '-U', match: {regex: '[0-9]+'}}], optional_values: ['--unified', '--color', '--word-diff'], require_all: comparison}}}));
  gate.on_unmet.message = noIndexMessage;
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  for (const id of changedRules) approveFolders(findEntry(pack.rules, id));
  pack.rules.push(archiveRule(pack));
  for (const id of changedGates) allowPatches(findEntry(pack.preconditions, id));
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
const compare = 'git diff --no-index --no-ext-diff --no-textconv';
const patches = [
  ['files', `${compare} -- package.json release.json`, 'allow'],
  ['no-separator', `${compare} package.json release.json`, 'allow'],
  ['folder-file', `${compare} -- package.json schemas/policy.schema.json`, 'allow'],
  ['pager', 'git --no-pager diff --no-index --no-ext-diff --no-textconv -- package.json release.json', 'allow'],
  ['from-folder', 'git -C docs diff --no-index --no-ext-diff --no-textconv -- ../package.json ../release.json', 'allow'],
  ['context', `${compare} -U5 -- package.json release.json`, 'allow'],
  ['context-long', `${compare} --unified=5 --color=never -- package.json release.json`, 'allow'],
  ['whitespace', `${compare} -w --word-diff -- package.json release.json`, 'allow'],
  ['names', `${compare} --name-status --exit-code -- package.json release.json`, 'allow'],
  ['stat', `${compare} --stat -- package.json release.json`, 'allow'],
  ['check', 'git diff --no-index --check -- package.json release.json', 'allow'],
  ['stat-folders', `${compare} --stat -- docs schemas`, 'allow'],
  ['folders', `${compare} -- docs schemas`, 'ask'],
  ['folder', `${compare} -- package.json docs`, 'ask'],
  ['outside', `${compare} -- package.json /outside/acme.json`, 'ask'],
  ['climbing', `${compare} -- package.json ../../acme.json`, 'ask'],
  ['git', `${compare} -- package.json .git/config`, 'ask'],
  ['environment', `${compare} -- package.json .env`, 'ask'],
  ['three', `${compare} -- package.json release.json LICENSE`, 'ask'],
  ['output', `${compare} --output=build/acme.patch -- package.json release.json`, 'ask'],
  ['output-abbreviated', `${compare} --outp=build/acme.patch -- package.json release.json`, 'ask'],
  ['driver', `${compare} --ext-diff -- package.json release.json`, 'ask'],
  ['driver-abbreviated', `${compare} --ext -- package.json release.json`, 'ask'],
  ['conversion', `${compare} --textconv -- package.json release.json`, 'ask'],
  ['order-file', `${compare} -O/outside/acme -- package.json release.json`, 'ask'],
  ['driver-default', 'git diff --no-index --no-textconv -- package.json release.json', 'ask'],
  ['conversion-default', 'git diff --no-index --no-ext-diff -- package.json release.json', 'ask'],
  ['plain', 'git diff --no-index package.json release.json', 'ask'],
  ['configuration', 'git -c diff.external=touch diff --no-index --no-ext-diff --no-textconv -- package.json /outside/acme.json', 'ask'],
];
/** Independent expected decisions, run from the registry's root. */
export const cases = {schema_version: 2, cases: [
  ...bothForms(patches).map(([name, request, expected]) => ({name: `no-index-patch-${name}`, ...request, expected})),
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

## Comparing two files

\`git diff --no-index\` prints the whole patch of two approved files without
asking, also when one is in a sibling worktree:

\`\`\`sh
git diff --no-index --no-ext-diff --no-textconv -- src/app.ts ../acme-feature/src/app.ts
\`\`\`

\`--no-ext-diff\` and \`--no-textconv\` are required, because without them Git can
run a configured program. Options that only shape the patch, such as \`-U5\`,
\`-w\`, \`--word-diff\` and \`--name-only\`, can be added. These still ask:

- folders, except with \`--stat\` or \`--check\`;
- a file outside the approved folders, or a protected one such as \`.env\`;
- \`--output\`, \`--ext-diff\`, \`--textconv\` and any option not listed here or in
  the pack.

Everything else follows [0.15.0](../0.15.0/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-approved-repositories.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
