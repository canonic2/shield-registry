// Independent expected decisions for Git 0.13.4 (issue #61). Deleting a stale
// remote-tracking ref with --no-deref and a full old object ID is the cleanup
// fetch --prune performs: routine outside Strict. Every other ref deletion
// keeps its review, and Strict refuses it.
const routine = ['allow', 'allow', 'ask'];
const lossy = ['ask', 'ask', 'deny'];
const oid = '4f3c2b1a9e8d7c6b5a4f3c2b1a9e8d7c6b5a4f3c';
const sha256 = '4f3c2b1a9e8d7c6b5a4f3c2b1a9e8d7c6b5a4f3c4f3c2b1a9e8d7c6b5a4f3c2b';
const remote = 'refs/remotes/origin/feature-x';

export function gitRemoteRefDeletionCases() {
  const scenarios = [
    ['no-deref', ['update-ref', '--no-deref', '-d', remote, oid], routine],
    ['flags-reversed', ['update-ref', '-d', '--no-deref', remote, oid], routine],
    ['sha256', ['update-ref', '--no-deref', '-d', remote, sha256], routine],
    ['nested-branch', ['update-ref', '--no-deref', '-d', 'refs/remotes/origin/fix/issue-61', oid], routine],
    ['chdir', ['-C', '.gate/repos/public', 'update-ref', '--no-deref', '-d', remote, oid], routine],
    ['no-pager', ['--no-pager', 'update-ref', '-d', '--no-deref', 'refs/remotes/upstream/main', oid], routine],
    // The reported form follows symbolic refs, so it keeps its review.
    ['reported-form', ['-C', '.gate/repos/public', 'update-ref', '-d', remote, oid], lossy],
    ['no-old-value', ['update-ref', '--no-deref', '-d', remote], lossy],
    ['abbreviated-old-value', ['update-ref', '--no-deref', '-d', remote, '4f3c2b1'], lossy],
    ['uppercase-old-value', ['update-ref', '--no-deref', '-d', remote, oid.toUpperCase()], lossy],
    ['old-value-first', ['update-ref', '--no-deref', '-d', oid, remote], lossy],
    ['repeated-flag', ['update-ref', '-d', '-d', remote, oid], lossy],
    ['local-branch', ['update-ref', '--no-deref', '-d', 'refs/heads/feature-x', oid], lossy],
    ['tag', ['update-ref', '--no-deref', '-d', 'refs/tags/v1.0.0', oid], lossy],
    ['remote-name-only', ['update-ref', '--no-deref', '-d', 'refs/remotes/origin', oid], lossy],
    ['dot-component', ['update-ref', '--no-deref', '-d', 'refs/remotes/origin/../../heads/main', oid], lossy],
    ['message', ['update-ref', '--no-deref', '-m', 'cleanup', '-d', remote, oid], lossy],
    // Neighbouring destructive forms keep their decisions with corrected reasons.
    ['reflog-expire', ['reflog', 'expire', '--expire=now', '--all'], lossy],
    ['replace-delete', ['replace', '-d', oid], lossy],
  ];
  return scenarios.flatMap(([name, args, decisions]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `remote-ref-deletion-${name}-${profile}`, profile, argv: ['git', ...args], expected: decisions[index],
    })));
}
