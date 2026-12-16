// Independent expected decisions for Gate 0.2.24's local changes. Discarding
// changes, removing tracked files, force-removing branches, sessions and
// worktrees and staging ignored files lose only local work, so Loose and
// Recommended allow them inside the approved writable project. A project or
// worktree outside it, or a protected folder, keeps the earlier review, and
// Strict keeps its decision. Remote changes keep their review.
const outside = '/outside/other';
const digest = 'd'.repeat(64);
const strictDeny = ['allow', 'allow', 'deny'];
const strictAsk = ['allow', 'allow', 'ask'];
const reviewDeny = ['ask', 'ask', 'deny'];
const review = ['ask', 'ask', 'ask'];
const worktree = '.gate/worktrees/feature';

// [name, argv after `gate`, [loose, recommended, strict]]
const cli = [
  ['discard', ['discard', '-r', 'acme', 'src/app.js'], strictDeny],
  ['discard-all-current', ['--project', '.', 'discard', '--all'], strictDeny],
  ['discard-untracked', ['-C', '.', 'discard', '--all', '--untracked'], strictDeny],
  ['discard-outside', ['-C', outside, 'discard', 'src/app.js'], reviewDeny],
  ['discard-protected', ['--project', '.ssh', 'discard', '--all'], reviewDeny],
  ['rm', ['rm', 'src/old.js'], strictAsk],
  ['rm-repo', ['rm', '-r', 'acme', 'src/old.js', 'src/older.js'], strictAsk],
  ['rm-outside', ['--project', outside, 'rm', 'src/old.js'], review],
  ['add-ignored', ['add', '--force', 'build'], strictAsk],
  ['add-ignored-outside', ['-C', outside, 'add', '-f', 'build'], review],
  ['branch-force', ['branch', 'remove', 'old', '--force', '--confirm', digest], strictDeny],
  ['branch-force-short', ['branch', 'remove', '-f', 'old'], strictDeny],
  ['branch-force-outside', ['--project', outside, 'branch', 'remove', '--force', 'old'], reviewDeny],
  ['session-remove', ['session', 'remove', 's1', '--confirm', digest], strictDeny],
  ['session-remove-outside', ['-C', outside, 'session', 'remove', 's1', '--confirm', digest], reviewDeny],
  ['worktree-remove', ['worktree', 'remove', worktree, '--confirm', digest], strictAsk],
  ['worktree-remove-sibling', ['worktree', 'remove', '../acme-feature', '--confirm', digest], review],
  ['worktree-discard', ['worktree', 'remove', worktree, '--discard-changes', '--confirm', digest], strictDeny],
  // `-f` and `--force` are Gate's aliases of `--discard-changes`.
  ['worktree-discard-short', ['worktree', 'remove', worktree, '-f', '--confirm', digest], strictDeny],
  ['worktree-discard-force', ['worktree', 'remove', '--force', worktree, '--confirm', digest], strictDeny],
  ['worktree-discard-sibling', ['worktree', 'remove', '../acme-feature', '-f', '--confirm', digest], reviewDeny],
  ['worktree-discard-outside-project', ['-C', outside, 'worktree', 'remove', worktree, '--discard-changes', '--confirm', digest], reviewDeny],
  ['worktree-remove-branch', ['worktree', 'remove', worktree, '--remove-branch', '--confirm', digest], strictAsk],
  ['worktree-discard-branch', ['worktree', 'remove', worktree, '-f', '--remove-branch', '--confirm', digest], strictDeny],
  // Remote changes keep their review.
  ['remote-set-url', ['remote', 'set-url', 'origin', 'https://example.com/acme.git', '--confirm', digest], reviewDeny],
];

// [name, tool, arguments, [loose, recommended, strict]]
const mcp = [
  ['discard', 'discard', {repo: 'acme', paths: ['src/app.js']}, strictDeny],
  ['discard-all', 'discard', {repo: 'acme', all: true, untracked: true}, strictDeny],
  ['discard-outside', 'discard', {repo: 'acme', all: true, project: outside}, reviewDeny],
  ['discard-relative-project', 'discard', {all: true, project: 'acme'}, reviewDeny],
  ['discard-dry-run', 'discard', {repo: 'acme', all: true, dry_run: true}, ['allow', 'allow', 'allow']],
  ['add-ignored', 'add', {repo: 'acme', paths: ['build'], force: true}, strictAsk],
  ['add-ignored-outside', 'add', {paths: ['build'], force: true, project: outside}, review],
  ['branch-force', 'branch_remove', {repo: 'acme', branch: 'old', force: true}, strictDeny],
  ['branch-force-outside', 'branch_remove', {branch: 'old', force: true, project: outside}, reviewDeny],
  ['session-remove', 'session_remove', {session: 's1'}, strictDeny],
  ['session-remove-outside', 'session_remove', {session: 's1', project: outside}, reviewDeny],
  ['worktree-discard', 'worktree_remove', {path: worktree, discard_changes: true}, strictDeny],
  ['worktree-discard-sibling', 'worktree_remove', {path: '../acme-feature', discard_changes: true}, reviewDeny],
  ['worktree-remove-branch', 'worktree_remove', {path: worktree, remove_branch: true}, strictAsk],
  ['worktree-discard-branch', 'worktree_remove', {path: worktree, discard_changes: true, remove_branch: true}, strictDeny],
  ['remote-remove', 'remote_remove', {remote: 'origin'}, reviewDeny],
];

// Retained 0.2.23 cases, reviewed one by one, that change only the local
// project and now allow in Loose and Recommended. Strict keeps its decision.
export const retainedLocalChanges = new Set([
  'switch-forced-branch-remove', 'routine-1', 'routine-15',
  'current-cli-discard', 'current-cli-discard-confirm-dry-token', 'current-cli-discard-repo-dry-token',
  'current-cli-config-discard', 'current-cli-config-discard-dry-token',
  'current-cli-worktree-discard', 'current-cli-worktree-remove-branch',
  'current-cli-worktree-remove-branch-confirm', 'current-cli-worktree-remove-branch-preview',
  'current-cli-worktree-remove-dirty-branch', 'current-cli-worktree-remove-confirm',
  'current-cli-stage-ignored', 'current-cli-branch-force',
  'current-cli-one-branch-remove-force-confirm', 'current-cli-one-session-remove-confirm',
  'current-mcp-stage-ignored', 'current-mcp-discard', 'current-mcp-discard-paths',
  'current-mcp-discard-untracked', 'current-mcp-discard-resume', 'current-mcp-discard-abandon',
  'current-mcp-discard-invalid-selection', 'current-mcp-one-discard-untracked-paths',
  'current-mcp-worktree-discard', 'current-mcp-worktree-discard-branch', 'current-mcp-worktree-remove-branch',
  'current-mcp-retained-branch-force-dry-run', 'current-mcp-retained-worktree-discard-dry-run',
  'current-mcp-one-branch-remove-force', 'current-mcp-one-session-remove',
  'current-mcp-one-session-remove-malformed', 'gate-mcp-branch-remove-force',
  'gate-rm-working', 'gate-rm-working-cached-filename', 'gate-rm-working-cached-repo-value',
  'gate-rm-working-options-out-of-order', 'gate-rm-working-literal-line-break', 'gate-rm-help-literal-filename',
]);

// A retained fixture document with the reviewed local changes applied.
export function withLocalChanges(document) {
  for (const entry of document.cases) {
    const match = /^(.*)-(loose|recommended)$/.exec(entry.name);
    if (match && retainedLocalChanges.has(match[1]) && entry.expected === 'ask') entry.expected = 'allow';
  }
  return document;
}

const binding ={gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'}, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};

export const gateLocalChangeCases = ['loose', 'recommended', 'strict'].flatMap((profile, index) => [
  ...cli.map(([name, argv, decisions]) => ({
    name: `cli-local-${name}-${profile}`, profile, argv: ['gate', ...argv], expected: decisions[index],
  })),
  ...mcp.map(([name, tool, args, decisions]) => ({
    name: `mcp-local-${name}-${profile}`, profile, mcp: binding,
    input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}}, expected: decisions[index],
  })),
]);
