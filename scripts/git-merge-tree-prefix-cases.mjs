// Independent expected decisions for Git 0.13.5. `git merge-tree` computes a
// merge without changing refs, the index or the work tree, so it is routine
// outside Strict; the Codex prefix changes where Codex runs it, not Shield's
// decision. Forms outside the reviewed grammar keep the command's general
// allowance.
const routine = ['allow', 'allow', 'ask'];

export function gitMergeTreePrefixCases() {
  const scenarios = [
    ['write-tree', ['git', 'merge-tree', '--write-tree', 'main', 'feature'], routine],
    ['name-only', ['git', 'merge-tree', '--write-tree', '--name-only', '--no-messages', '-z', 'HEAD', 'origin/main'], routine],
    ['merge-base', ['git', 'merge-tree', '--merge-base', '4f3c2b1', 'HEAD', 'topic'], routine],
    ['merge-base-equals', ['git', 'merge-tree', '--merge-base=4f3c2b1', 'HEAD', 'topic'], routine],
    ['strategy-option', ['git', 'merge-tree', '-X', 'ours', 'HEAD', 'topic'], routine],
    ['quiet', ['git', 'merge-tree', '--write-tree', '--quiet', 'HEAD', 'topic'], routine],
    ['unrelated', ['git', 'merge-tree', '--allow-unrelated-histories', 'HEAD', 'topic'], routine],
    ['plain', ['git', 'merge-tree', 'HEAD', 'topic'], routine],
    ['trivial-merge', ['git', 'merge-tree', '--trivial-merge', '4f3c2b1', 'HEAD', 'topic'], routine],
    // Outside the reviewed grammar, the command's general allowance applies.
    ['stdin', ['git', 'merge-tree', '--stdin'], routine],
    ['no-pager', ['git', '--no-pager', 'merge-tree', 'HEAD', 'topic'], routine],
  ];
  return scenarios.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `merge-tree-${name}-${profile}`, profile, argv, expected: decisions[index],
    })));
}
