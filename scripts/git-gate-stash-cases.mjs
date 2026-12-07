// Independent expected decisions for Git 0.13.3 (issue #58). The reviewed Gate
// stash restore is routine outside Strict. Under its Codex prefix anything else
// asks; other selectors and stash commands keep their ordinary decisions.
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const gate = ['git', '--git-dir=.gate/repos/public/.git', '--work-tree=.'];

export function gitGateStashCases() {
  const scenarios = [
    ['object-id', [...gate, 'stash', 'apply', '4f3c2b1a9e8d7c6b5a4f3c2b1a9e8d7c6b5a4f3c'], routine],
    ['abbreviated-id', [...gate, 'stash', 'apply', '4f3c2b1'], routine],
    ['stash-entry', [...gate, 'stash', 'apply', 'stash@{2}'], routine],
    ['latest', [...gate, 'stash', 'apply'], routine],
    ['index', [...gate, 'stash', 'apply', '--index', 'stash@{0}'], routine],
    ['quiet', [...gate, 'stash', 'apply', '-q', '4f3c2b1'], routine],
    // Under the prefix, unreviewed arguments ask.
    ['two-references', [...gate, 'stash', 'apply', 'stash@{0}', 'stash@{1}'], review],
    ['branch-name', [...gate, 'stash', 'apply', 'main'], review],
    ['unknown-option', [...gate, 'stash', 'apply', '--3way', 'stash@{0}'], review],
    ['uppercase-id', [...gate, 'stash', 'apply', '4F3C2B1'], review],
    ['short-id', [...gate, 'stash', 'apply', '4f3c2b'], review],
    // Outside the prefix, the ordinary decisions apply.
    ['swapped-selectors', ['git', '--work-tree=.', '--git-dir=.gate/repos/public/.git', 'stash', 'apply', 'stash@{0}'], review],
    ['other-work-tree', ['git', '--git-dir=.gate/repos/public/.git', '--work-tree=scripts', 'stash', 'apply', 'stash@{0}'], review],
    ['other-git-dir', ['git', '--git-dir=.gate/repos/private/.git', '--work-tree=.', 'stash', 'apply', 'stash@{0}'], review],
    ['pop', [...gate, 'stash', 'pop', 'stash@{0}'], review],
    ['plain-apply', ['git', 'stash', 'apply', 'stash@{0}'], routine],
  ];
  return scenarios.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `gate-stash-${name}-${profile}`, profile, argv, expected: decisions[index],
    })));
}
