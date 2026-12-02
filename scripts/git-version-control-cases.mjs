// Independent expected decisions for Git 0.13.0. An agent cannot work without
// version control, so amending the last commit, publishing a branch and a
// leased rewrite of a branch other than main or master are everyday work.
// Strict still reviews them.
const everyday = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const lossy = ['ask', 'ask', 'deny'];

// Earlier fixtures whose expectation changes. A plain push, including one to
// main, only fast-forwards the remote branch; amending replaces a local commit
// the reflog keeps.
export const versionControlChanged = new Map([
  ['push', everyday],
  ['amend', everyday],
  ['everyday-push', everyday],
  ['everyday-push-upstream', everyday],
  ['noop-editor-push', everyday],
  ['gate-rebase-different-operation', everyday],
]);

const lease = '--force-with-lease';
export function gitVersionControlCases() {
  const scenarios = [
    // Publishing a branch.
    ['push-main', ['push', 'origin', 'main'], everyday],
    ['push-head', ['push', 'origin', 'HEAD'], everyday],
    ['push-default', ['push'], everyday],
    ['push-tags', ['push', '--tags', 'origin'], everyday],
    ['push-unknown-option', ['push', '--some-future-option', 'origin', 'feature-x'], everyday],
    // A leased rewrite of a named branch other than main or master.
    ['lease-branch', ['push', lease, 'origin', 'feature-x'], everyday],
    ['lease-expected', ['push', `${lease}=feature-x:0123abcd`, 'origin', 'feature-x'], everyday],
    ['lease-refspec', ['push', lease, 'origin', 'HEAD:feature-x'], everyday],
    ['lease-includes', ['push', lease, '--force-if-includes', '-u', 'origin', 'feature-x'], everyday],
    ['lease-pager', ['--no-pager', 'push', lease, 'origin', 'feature-x'], everyday],
    ['lease-editor', ['-c', 'core.editor=true', 'push', lease, 'origin', 'feature-x'], everyday],
    // A leased rewrite of main, master, the current branch or an unnamed
    // destination keeps its review; Strict refuses it.
    ['lease-main', ['push', lease, 'origin', 'main'], lossy],
    ['lease-master', ['push', `${lease}=master`, 'origin', 'master'], lossy],
    ['lease-refs-main', ['push', lease, 'origin', 'refs/heads/main'], lossy],
    ['lease-refspec-main', ['push', lease, 'origin', 'feature-x:main'], lossy],
    ['lease-refspec-refs-main', ['push', lease, 'origin', 'HEAD:refs/heads/main'], lossy],
    ['lease-head', ['push', lease, 'origin', 'HEAD'], lossy],
    ['lease-current', ['push', lease], lossy],
    ['lease-remote-only', ['push', lease, 'origin'], lossy],
    ['lease-two-branches', ['push', lease, 'origin', 'feature-x', 'main'], lossy],
    ['lease-all', ['push', lease, '--all', 'origin'], lossy],
    ['lease-mirror', ['push', lease, '--mirror', 'origin'], lossy],
    ['lease-tags', ['push', lease, '--tags', 'origin', 'feature-x'], lossy],
    ['lease-heads-main', ['push', lease, 'origin', 'heads/main'], lossy],
    ['lease-refspec-heads-main', ['push', lease, 'origin', 'feature-x:heads/main'], lossy],
    // `--signed` takes only an attached value; `main` is a second refspec.
    ['lease-signed-main', ['push', lease, 'origin', 'feature-x', '--signed', 'main'], lossy],
    ['lease-signed-attached', ['push', lease, '--signed=if-asked', 'origin', 'feature-x'], everyday],
    // Git accepts unambiguous prefixes of long options.
    ['lease-abbreviated', ['push', '--force-w', 'origin', 'main'], lossy],
    ['lease-abbreviated-branch', ['push', '--force-with', 'origin', 'feature-x'], lossy],
    ['force-abbreviated', ['push', '--forc', 'origin', 'feature-x'], lossy],
    ['delete-abbreviated', ['push', '--del', 'origin', 'main'], lossy],
    ['mirror-abbreviated', ['push', '--mirr', 'origin'], lossy],
    ['prune-abbreviated', ['push', '--pru', 'origin'], lossy],
    ['receive-pack-abbreviated', ['push', '--rece=/tmp/helper', 'origin', 'feature-x'], review],
    ['exec-abbreviated', ['push', '--exe=/tmp/helper', 'origin', 'feature-x'], review],
    ['upload-pack-abbreviated', ['fetch', '--upl=/tmp/helper', 'origin'], review],
    // Ordinary options that share those prefixes stay everyday.
    ['push-follow-tags', ['push', '--follow-tags', 'origin', 'feature-x'], everyday],
    ['push-progress', ['push', '--progress', 'origin', 'feature-x'], everyday],
    ['ls-remote-exit-code', ['ls-remote', '--exit-code', 'origin', 'feature-x'], everyday],
    ['fetch-update-shallow', ['fetch', '--update-shallow', 'origin'], everyday],
    // Other forced, deleting and program-running pushes keep their decisions.
    ['force', ['push', '--force', 'origin', 'feature-x'], lossy],
    ['force-short', ['push', '-f', 'origin', 'feature-x'], lossy],
    ['lease-and-force', ['push', lease, '--force', 'origin', 'feature-x'], lossy],
    ['lease-plus', ['push', lease, 'origin', '+feature-x'], lossy],
    ['delete', ['push', '--delete', 'origin', 'feature-x'], lossy],
    ['delete-refspec', ['push', 'origin', ':feature-x'], lossy],
    // The lease check does not place --receive-pack, so the lease review
    // applies beside the program review; Strict refuses.
    ['lease-receive-pack', ['push', lease, '--receive-pack=/tmp/helper', 'origin', 'feature-x'], lossy],
    // Amending the last commit.
    ['amend-no-edit', ['commit', '--amend', '--no-edit'], everyday],
    ['amend-all', ['commit', '-a', '--amend', '-m', 'fix'], everyday],
    ['amend-reset-author', ['commit', '--amend', '--reset-author', '--no-edit'], everyday],
    ['amend-hook-bypass', ['commit', '--amend', '--no-verify', '-m', 'fix'], review],
    ['amend-hook-bypass-short', ['commit', '--amend', '-n', '-m', 'fix'], review],
  ];
  return scenarios.flatMap(([name, argv, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `version-control-${name}-${profile}`, profile, argv: ['git', ...argv], expected: decisions[index],
    })));
}
