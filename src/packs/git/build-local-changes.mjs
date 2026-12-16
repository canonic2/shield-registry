// Git 0.13.8: allow operations whose only risk is losing local work, when Git
// runs in an approved writable folder.
//
// Hard resets, forced checkouts and switches, branch and tag deletion, forced
// `rm` and `mv`, dropping stashes, removing worktrees and restoring or
// cleaning working files change only the repository's own files, index and
// refs. Loose and Recommended allow them from a writable working folder, and a
// removed worktree must be writable too; otherwise the earlier decision
// applies. Strict keeps its decision. `-C`, `--git-dir` and `--work-tree`
// forms keep the repository-path checks. `clean -x`/`-X`, reflog, ref, note and replace-ref
// deletion, submodules, pushes and fetches keep their review.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {gitLocalChangeCases, withLocalChanges} from './local-change-cases.mjs';

export const version = '0.13.8';
export const previous = packDirectory('git', '0.13.7');
export const candidate = packDirectory('git', version);

const message = 'Run Git in an approved writable folder to change or discard local work, or approve this request.';
const writable = {within: {root: 'write'}, exclude: [
  {root: 'project', path: '.git'}, {root: 'project', path: '.shield'},
  {root: 'project', path: '.ssh'}, {root: 'project', path: '.aws'},
]};

// Rules whose own grammar can allow.
export const relaxedRules = ['form-58-checkout', 'stash-drop', 'stash-clear', 'worktree-prune', 'worktree-removal'];

// A token scan can only review, so each scanned rule becomes a grammar that
// names the destructive options it requires. The scan stays as a
// precondition: a plain form the grammar cannot parse, or one run outside the
// writable roots, keeps its earlier decision.
const grammar = (prefix, flags, values, requireAny) => ({kind: 'options', prefix, flags, values, operands: true,
  unknown_options: 'skip', require_any: requireAny});
export const scannedRules = {
  'discarding-reset': grammar(['reset'],
    ['--hard', '--merge', '--keep', '--soft', '--mixed', '--quiet', '-q', '--no-quiet', '--refresh', '--no-refresh',
      '--recurse-submodules', '--no-recurse-submodules', '-N', '--intent-to-add'],
    ['--pathspec-from-file'], ['--hard', '--merge', '--keep']),
  'forced-checkout': grammar(['checkout'],
    ['--force', '-f', '--overwrite-ignore', '--no-overwrite-ignore', '--quiet', '-q', '--detach', '--ours', '--theirs',
      '--merge', '-m', '--guess', '--no-guess', '--progress', '--no-progress', '--recurse-submodules',
      '--no-recurse-submodules', '--ignore-other-worktrees', '-l'],
    ['-B', '-b', '--orphan', '--conflict'], ['--force', '-f', '-B', '--overwrite-ignore']),
  'forced-switch': grammar(['switch'],
    ['--force', '-f', '--discard-changes', '--quiet', '-q', '--detach', '-d', '--guess', '--no-guess', '--merge', '-m',
      '--progress', '--no-progress', '--recurse-submodules', '--no-recurse-submodules', '--ignore-other-worktrees',
      '--no-track'],
    ['-C', '--force-create', '-c', '--create', '--orphan', '--conflict'],
    ['--force', '-f', '--discard-changes', '-C', '--force-create']),
  'deleting-or-replacing-branch': grammar(['branch'],
    ['-D', '-d', '--delete', '-f', '--force', '-M', '-m', '--move', '-C', '-c', '--copy', '-r', '--remotes',
      '--quiet', '-q'],
    [], ['-D', '-f', '--force', '-M', '-C']),
  'deleting-or-replacing-tag': grammar(['tag'],
    ['-d', '--delete', '-f', '--force', '-a', '--annotate', '-s', '--sign', '--no-sign', '-e', '--edit', '--no-edit'],
    ['-m', '--message', '-F', '--file', '-u', '--local-user', '--cleanup'], ['-d', '--delete', '-f', '--force']),
  'forced-removal': grammar(['rm'],
    ['-f', '--force', '-r', '--cached', '-n', '--dry-run', '-q', '--quiet', '--ignore-unmatch', '--sparse',
      '--pathspec-file-nul'],
    ['--pathspec-from-file'], ['-f', '--force']),
  'overwriting-move': grammar(['mv'], ['-f', '--force', '-k', '-n', '--dry-run', '-v', '--verbose', '--sparse'], [],
    ['-f', '--force']),
  'forced-worktree-removal': grammar(['worktree', 'remove'], ['--force', '-f'], [], ['--force', '-f']),
};

const worktreeRemoval = {kind: 'options', prefix: ['worktree', 'remove'], flags: ['--force', '-f'], values: [], operands: true};
const removesWorktree = id => id.endsWith('worktree-removal');

// Worktree `restore` and `clean` decided by the catch-all before. Staged
// restores and dry runs keep their own rules; `clean -x`/`-X` stay unmatched.
export const addedRules = [
  {
    id: 'restore-working-files',
    conditions: {domain: 'argv', executable: 'git', arguments: {kind: 'options', prefix: ['restore'],
      flags: ['--worktree', '-W', '--staged', '-S', '--quiet', '-q', '--progress', '--no-progress', '--ours', '--theirs',
        '--merge', '-m', '--ignore-unmerged', '--overlay', '--no-overlay', '--ignore-skip-worktree-bits',
        '--recurse-submodules', '--no-recurse-submodules'],
      values: ['--source', '-s', '--conflict'], operands: true, forbid: ['--staged', '-S'], optional_values: []}},
    reason: 'Restore working files from the index or a commit, discarding their uncommitted changes.',
    decision: {loose: 'ask', recommended: 'ask', strict: 'deny'},
    invocation: 'git',
  },
  {
    id: 'clean-files',
    conditions: {domain: 'argv', executable: 'git', arguments: {kind: 'options', prefix: ['clean'],
      flags: ['--force', '-f', '-d', '--quiet', '-q', '--dry-run', '-n', '--interactive', '-i'],
      values: ['--exclude', '-e'], operands: true, forbid: ['--dry-run', '-n'], optional_values: []}},
    reason: 'Delete untracked files that are not ignored.',
    decision: {loose: 'ask', recommended: 'ask', strict: 'deny'},
    invocation: 'git',
  },
];

function relax(rule, requirements) {
  const unmet = Object.fromEntries(Object.entries(rule.decision)
    .map(([profile, decision]) => [profile, decision === 'allow' ? 'ask' : decision]));
  rule.requirements = requirements;
  rule.on_unmet = {decision: unmet, message};
  rule.decision = {loose: 'allow', recommended: 'allow', strict: rule.decision.strict};
}

export async function gitLocalChangesPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  const rules = new Map(pack.rules.map(rule => [rule.id, rule]));
  for (const rule of addedRules) {
    if (rules.has(rule.id)) throw Error(`Git rule ${rule.id} already exists`);
    pack.rules.push(structuredClone(rule));
    rules.set(rule.id, pack.rules.at(-1));
  }
  const requirementsFor = id => ({cwd: {within: {root: 'write'}},
    ...removesWorktree(id) && {argument_paths: {grammar: worktreeRemoval, operands: {path: writable}}}});
  for (const [id, arguments_] of Object.entries(scannedRules)) {
    const rule = rules.get(id);
    if (rule?.conditions.arguments.kind !== 'risk_tokens') throw Error(`Git rule ${id} is not a token scan`);
    pack.preconditions.push({id: `${id}-writable`, conditions: structuredClone(rule.conditions),
      requires_any: [{...requirementsFor(id), arguments: structuredClone(arguments_)}],
      on_unmet: {decision: structuredClone(rule.decision), message}});
    rule.conditions.arguments = arguments_;
  }
  for (const id of [...relaxedRules, ...Object.keys(scannedRules), ...addedRules.map(rule => rule.id)]) {
    const rule = rules.get(id);
    if (!rule) throw Error(`Git rule ${id} is missing`);
    relax(rule, requirementsFor(id));
  }
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Git permissions ${version}

Loose and Recommended allow operations whose only risk is losing local work
when Git runs in an approved writable folder:

\`\`\`sh
git reset --hard HEAD~1
git restore src/app.js
git checkout -- src/app.js
git clean -fd
git rm -f src/old.js
git branch -D old-feature
git stash drop
git worktree remove --force ../acme-feature   # when that folder is writable
\`\`\`

Forced \`switch\` and \`checkout\`, \`mv -f\`, tag deletion, \`stash clear\`
and \`worktree prune\` decide the same way. From a folder outside the writable
roots, or for a worktree outside them, these keep their earlier review.
Strict keeps its decisions.

\`git clean -x\` and \`-X\`, which also delete ignored files such as \`.env\`,
keep their review, as do reflog, ref, note and replace-ref deletion, submodule
changes, forced pushes and fetches, and commands that run other programs.
\`-C\`, \`--git-dir\` and \`--work-tree\` forms keep their repository-path checks:
they decide the same way only when those folders are approved, and keep their
review for another repository such as \`git -C /other/repo reset --hard\`.

A whole-tree operation such as \`reset --hard\` or \`clean -fd\` acts on the
repository that contains the working folder. When that repository's root lies
above the approved writable folder, the operation reaches files outside it.

Other decisions follow [0.13.7](../0.13.7/README.md).

Generate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-local-changes.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  for (const name of ['LICENSE', 'commands.json']) await copyFile(new URL(name, previous), new URL(name, candidate));
  for (const name of await caseFileNames(previous)) {
    const document = withLocalChanges(JSON.parse(await readFile(new URL(name, previous))));
    await writeFile(new URL(name, candidate), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await gitLocalChangesPack()) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify({schema_version: 1, cases: gitLocalChangeCases}, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
