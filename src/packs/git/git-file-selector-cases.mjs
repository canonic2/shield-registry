// Independent decisions for Git 0.13.9: `--git-dir` naming a linked worktree's
// Git file decides like the folder it resolves to.
const profiles = ['loose', 'recommended', 'strict'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const format = '--format=%H %an%n%B---';

const expand = (prefix, scenarios) => scenarios.flatMap(([name, argv, decisions]) =>
  profiles.map((profile, index) => ({
    name: `${prefix}-${name}-${profile}`, profile, argv: ['git', ...argv], expected: decisions[index],
  })));

// Retained cases that name `.gate/repos/public/.git`, which does not exist in
// the registry checkout the fixtures run from. A missing Git directory leaves
// nothing to verify, so Loose and Recommended now ask; in a real Gate layout
// the same forms allow (`gitFileProjectCases`).
export const missingGateDirectory = new Set([
  ...['object-id', 'abbreviated-id', 'stash-entry', 'latest', 'index', 'quiet'].map(name => `gate-stash-${name}`),
  'tree-repository-paths-gate-checkout', 'tree-repository-paths-gate-bash',
]);

export function withMissingGateDirectory(document) {
  for (const entry of document.cases) {
    const base = entry.name.replace(/-(loose|recommended|strict)$/, '');
    if (missingGateDirectory.has(base) && entry.profile !== 'strict' && entry.expected === 'allow') entry.expected = 'ask';
  }
  return document;
}

// Run from the registry checkout, whose `.git` is a folder: a selection that
// accepts a Git file still decides a Git folder as before.
export function gitFileSelectorCases() {
  return expand('git-file-selectors', [
    ['folder-log', ['--git-dir=.git', 'log', '-3', format], routine],
    ['folder-ls-tree', ['--git-dir', '.git', 'ls-tree', '--name-only', 'HEAD'], routine],
    ['folder-diff', ['--git-dir=.git', '--work-tree=.', 'diff', '--stat'], routine],
    ['folder-outside', ['--git-dir=../other/.git', 'log', '-3'], review],
    ['folder-protected', ['--git-dir=.shield', 'log', '-3'], review],
    ['folder-external-diff', ['--git-dir=.git', 'log', '-p', '--ext-diff'], review],
  ]).concat(expand('no-index-folders', [
    ['stat', [...folderStat, 'src/packs/git', 'src/packs/node'], routine],
    ['stat-trailing-slash', [...folderStat, 'src/packs/git/', 'src/packs/node/'], routine],
    ['check', ['diff', '--no-index', '--check', '--no-ext-diff', '--no-textconv', 'src/packs/git', 'src/packs/node'], routine],
    ['folder-and-file', [...folderStat, 'src/packs/git', 'README.md'], routine],
    ['without-no-ext-diff', ['diff', '--no-index', '--stat', '--no-textconv', 'src/packs/git', 'src/packs/node'], review],
    ['patch', ['diff', '--no-index', '--no-ext-diff', '--no-textconv', 'src/packs/git', 'src/packs/node'], review],
    ['output', [...folderStat, '--output=review.diff', 'src/packs/git', 'src/packs/node'], review],
    ['outside', [...folderStat, '..', 'src/packs/node'], review],
    ['repository', [...folderStat, '.git', 'src/packs/node'], review],
    ['three-operands', [...folderStat, 'src/packs/git', 'src/packs/node', 'src/packs/php'], review],
  ]));
}

const folderStat = ['diff', '--no-index', '--stat', '--no-ext-diff', '--no-textconv'];

// Run in a test-owned project laid out like a Gate checkout:
//   repo/                      main repository, inside the project
//   .gate/worktrees-public/wt  its linked worktree, whose .git is a Git file
//   .gate/repos/public         link to that worktree
//   forged/.git                Git file whose administrative folder does not link back
//   stray/.git                 Git file naming a repository outside the project
//   external/.git              linked worktree of a repository outside the project
//   old/, new/                 plain folders to compare
//   linked/outside             link to a folder outside the project
//   .env, .shield/             protected entries at the project root
// `project` is the project's absolute path.
export function gitFileProjectCases(project) {
  const gate = '.gate/repos/public/.git';
  return expand('git-file-project', [
    ['gate-log', [`--git-dir=${gate}`, 'log', '-3', format], routine],
    ['gate-log-absolute', [`--git-dir=${project}/${gate}`, 'log', '-3', format], routine],
    ['gate-log-separate', ['--git-dir', gate, '--no-pager', 'log', '--oneline'], routine],
    ['gate-ls-tree', [`--git-dir=${gate}`, '--work-tree=.', 'ls-tree', '--name-only', 'HEAD'], routine],
    ['gate-diff', [`--git-dir=${project}/${gate}`, '--work-tree=.', 'diff', '--stat', 'HEAD'], routine],
    ['gate-stash-apply', [`--git-dir=${gate}`, '--work-tree=.', 'stash', 'apply', 'stash@{0}'], routine],
    ['worktree-git-file', ['--git-dir=.gate/worktrees-public/wt/.git', 'log', '-3'], routine],
    ['forged-git-file', ['--git-dir=forged/.git', 'log', '-3'], review],
    ['stray-git-file', ['--git-dir=stray/.git', 'log', '-3'], review],
    ['external-worktree', ['--git-dir=external/.git', 'log', '-3'], review],
    ['forged-diff', ['--git-dir=forged/.git', '--work-tree=.', 'diff', '--stat'], review],
    ['stray-stash-apply', ['--git-dir=stray/.git', '--work-tree=.', 'stash', 'apply'], review],
    ['gate-external-diff', [`--git-dir=${gate}`, 'log', '-p', '--ext-diff'], review],
    ['gate-text-conversion', [`--git-dir=${gate}`, 'diff', '--textconv'], review],
    ['folders', [...folderStat, 'old', 'new'], routine],
    // Git compares a link inside a folder as a link: it reads its target path,
    // not what it points to.
    ['folder-with-outside-link', [...folderStat, 'old', 'linked'], routine],
    ['folder-is-outside-link', [...folderStat, 'old', 'linked/outside'], review],
    // A walk from the project root covers .env, .shield and .git.
    ['project-root', [...folderStat, '.', 'old'], review],
    ['protected-folder', [...folderStat, '.shield', 'old'], review],
  ]);
}
