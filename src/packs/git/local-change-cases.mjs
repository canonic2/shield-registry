// Independent expected decisions for Git 0.13.8. Operations whose only risk is
// losing local work are allowed in Loose and Recommended from the approved
// writable project, and keep their earlier review for a worktree outside it.
// Strict keeps its decisions. Ignored-file cleaning, history and remote
// changes, and selector forms keep their review.
const strictDeny = ['allow', 'allow', 'deny'];
const strictAsk = ['allow', 'allow', 'ask'];
const reviewDeny = ['ask', 'ask', 'deny'];
const review = ['ask', 'ask', 'ask'];
const allow = ['allow', 'allow', 'allow'];

// [name, argv after `git`, [loose, recommended, strict]]
const cli = [
  ['reset-hard', ['reset', '--hard'], strictDeny],
  ['reset-hard-commit', ['reset', '--hard', 'HEAD~1'], strictDeny],
  ['reset-keep', ['reset', '--keep', 'origin/main'], strictDeny],
  ['reset-hard-no-pager', ['--no-pager', 'reset', '--hard'], strictDeny],
  ['restore', ['restore', 'src/app.js'], strictDeny],
  ['restore-source', ['restore', '--source', 'HEAD~2', '--worktree', 'src/app.js'], strictDeny],
  ['restore-staged', ['restore', '--staged', 'src/app.js'], strictAsk],
  ['checkout-path', ['checkout', '--', 'src/app.js'], strictAsk],
  ['checkout-branch', ['checkout', 'main'], strictAsk],
  ['checkout-force', ['checkout', '-f', 'main'], strictDeny],
  ['switch-force', ['switch', '--discard-changes', 'main'], strictDeny],
  ['switch-force-create', ['switch', '-C', 'feature', 'main'], strictDeny],
  ['clean', ['clean', '-f'], strictDeny],
  ['clean-dirs', ['clean', '-fd', 'build'], strictDeny],
  ['clean-dry-run', ['clean', '-n', '-d'], allow],
  ['clean-ignored', ['clean', '-fdx'], reviewDeny],
  ['clean-only-ignored', ['clean', '-f', '-X'], reviewDeny],
  ['rm-force', ['rm', '-f', 'src/old.js'], strictDeny],
  ['rm-force-cached', ['rm', '--cached', '-rf', 'build'], strictDeny],
  ['mv-force', ['mv', '-f', 'a.txt', 'b.txt'], strictDeny],
  ['branch-delete', ['branch', '-D', 'old-feature'], strictDeny],
  ['branch-force-move', ['branch', '-M', 'main'], strictDeny],
  ['tag-delete', ['tag', '-d', 'v1.0.0'], strictDeny],
  ['stash-drop', ['stash', 'drop', 'stash@{0}'], strictDeny],
  ['stash-clear', ['stash', 'clear'], strictDeny],
  ['worktree-prune', ['worktree', 'prune'], strictDeny],
  ['worktree-remove', ['worktree', 'remove', 'worktrees/feature'], strictAsk],
  ['worktree-remove-force', ['worktree', 'remove', '--force', 'worktrees/feature'], strictDeny],
  ['worktree-remove-sibling', ['worktree', 'remove', '../acme-feature'], ['ask', 'ask', 'ask']],
  ['worktree-remove-force-sibling', ['worktree', 'remove', '-f', '../acme-feature'], reviewDeny],
  ['worktree-remove-protected', ['worktree', 'remove', '-f', '.ssh'], reviewDeny],
  // Selector forms, history and remote changes keep their review.
  ['reset-hard-chdir', ['-C', '/outside/other', 'reset', '--hard'], reviewDeny],
  ['reset-hard-git-dir', ['--git-dir=/outside/other/.git', '--work-tree=/outside/other', 'reset', '--hard'], review],
  ['reflog-expire', ['reflog', 'expire', '--expire=now', '--all'], reviewDeny],
  ['ref-delete', ['update-ref', '-d', 'refs/heads/old'], reviewDeny],
  ['push-force', ['push', '--force', 'origin', 'main'], reviewDeny],
];

export const gitLocalChangeCases = ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  cli.map(([name, argv, decisions]) => ({
    name: `local-${name}-${profile}`, profile, argv: ['git', ...argv], expected: decisions[index],
  })));

// Retained 0.13.7 cases, reviewed one by one, that change only local work in
// the project and now allow in Loose and Recommended. Strict keeps its decision.
export const retainedLocalChanges = new Set([
  'worktree-remove', 'worktree-force', 'discard', 'everyday-rm-cluster', 'everyday-branch-cluster',
  'everyday-checkout-cluster', 'everyday-reset-hard', 'everyday-clean', 'noop-editor-reset-hard',
  // `--git-dir=.git --work-tree=.` from the project names the project itself.
  'repository-paths-mutation',
]);

export function withLocalChanges(document) {
  for (const entry of document.cases) {
    const match = /^(.*)-(loose|recommended)$/.exec(entry.name ?? '');
    if (match && retainedLocalChanges.has(match[1]) && entry.expected === 'ask') entry.expected = 'allow';
  }
  return document;
}
