// The same operations in Git and Gate, with one expected result for both:
// the setting they follow, or a decision that holds with every value.
const oid = '0123456789abcdef0123456789abcdef01234567';
const digest = 'd'.repeat(64);

// [name, git arguments, gate arguments, setting or decision]
const operations = [
  ['leased-push', ['push', '--force-with-lease', 'origin', 'feature-x'],
    ['push', 'origin', 'feature-x', '--force-with-lease', oid], 'force_pushes'],
  ['leased-push-main', ['push', '--force-with-lease', 'origin', 'main'],
    ['push', 'origin', 'main', '--force-with-lease', oid], 'ask'],
  ['leased-push-onto-main', ['push', '--force-with-lease', 'origin', 'feature-x:main'],
    ['push', 'origin', 'feature-x', '--destination', 'main', '--force-with-lease', oid], 'ask'],
  ['leased-push-unnamed', ['push', '--force-with-lease'], ['push', '--force-with-lease', oid], 'ask'],
  ['push', ['push', 'origin', 'feature-x'], ['push', 'origin', 'feature-x'], 'allow'],
  ['delete-remote-branch', ['push', 'origin', '--delete', 'old'],
    ['branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', 'old', '--confirm', digest], 'remote_branch_deletion'],
  ['delete-remote-branches', ['push', '--delete', 'origin', 'old', 'older'],
    ['branch', '-D', '-r', 'acme', '--remote', 'origin', 'old', 'older'], 'remote_branch_deletion'],
  ['delete-remote-main', ['push', 'origin', '--delete', 'main'],
    ['branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', 'main', '--confirm', digest], 'ask'],
  ['delete-remote-with-master', ['push', 'origin', '--delete', 'old', 'refs/heads/master'],
    ['branch', '-D', '-r', 'acme', '--remote', 'origin', 'old', 'refs/heads/master'], 'ask'],
  ['delete-local-branch', ['branch', '-D', 'old'], ['branch', '-D', '-r', 'acme', 'old'], 'allow'],
  ['rename-remote', ['remote', 'rename', 'origin', 'upstream'],
    ['remote', 'rename', '-r', 'acme', 'origin', 'upstream', '--confirm', digest], 'remote_changes'],
  ['remove-remote', ['remote', 'remove', 'origin'],
    ['remote', 'remove', '-r', 'acme', 'origin', '--confirm', digest], 'remote_changes'],
  ['rm-remote', ['remote', 'rm', 'origin'], ['remote', 'rm', '-r', 'acme', 'origin', '--confirm', digest], 'remote_changes'],
  ['list-remotes', ['remote', '-v'], ['remote', '-v'], 'allow'],
];
const decisions = ['allow', 'ask', 'deny'];

/** The shared operations for `git` or `gate`, as rows for `settingCases`. */
export function versionControlRows(tool) {
  const rows = operations.map(([name, git, gate, result]) => [name, {argv: [tool, ...(tool === 'git' ? git : gate)]}, result]);
  return {follows: rows.filter(([, , result]) => !decisions.includes(result)),
    always: rows.filter(([, , result]) => decisions.includes(result))};
}
