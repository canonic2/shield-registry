// Independent expected decisions for what Gate 0.44.0 added. Continuing or
// abandoning a cherry-pick is local work. Removing several worktrees is
// decided like removing one, for every folder listed. Forcing the deletion of
// branches on a remote can lose shared commits, so it asks; previews and
// unforced deletions, which Gate limits to kept branches, do not.
const outside = '/outside/other';
const digest = 'd'.repeat(64);
const one = '.gate/worktrees/one';
const two = '.gate/worktrees/two';

// [name, argv after `gate`, expected]
const cli = [
  ['remote-force', ['branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', 'old', '--confirm', digest], 'ask'],
  ['remote-force-short', ['branch', 'remove', '-f', '--repo', 'acme', '--remote=origin', 'old', 'older'], 'ask'],
  ['remote-force-json', ['--json', 'branch', 'remove', 'old', '-r', 'acme', '--force', '--remote', 'origin'], 'ask'],
  ['remote-force-current-project', ['-C', '.', 'branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', 'old'], 'ask'],
  ['remote-force-git-spelling', ['branch', '-D', '-r', 'acme', '--remote', 'origin', 'old'], 'ask'],
  ['remote-force-dry-run', ['branch', 'remove', '-r', 'acme', '--remote', 'origin', '--force', '--dry-run', 'old'], 'allow'],
  ['remote-unforced', ['branch', 'remove', '-r', 'acme', '--remote', 'origin', 'old'], 'allow'],
  ['remote-unforced-git-spelling', ['branch', '-d', '-r', 'acme', '--remote', 'origin', 'old'], 'allow'],
  ['local-force', ['branch', 'remove', '-r', 'acme', '--force', 'old', 'older'], 'allow'],
  ['local-force-git-spelling', ['branch', '-D', '-r', 'acme', 'old'], 'allow'],
  ['local-force-remote-name', ['branch', 'remove', '-r', 'acme', '--force', 'remote'], 'allow'],
  ['worktrees', ['worktree', 'remove', one, two, '--confirm', digest], 'allow'],
  ['worktrees-one-outside', ['worktree', 'remove', one, '/outside/two', '--confirm', digest], 'ask'],
  ['cherry-pick', ['cherry-pick', '-r', 'acme', '--continue'], 'allow'],
  ['cherry-pick-outside', ['-C', outside, 'cherry-pick', '-r', 'acme', '--abort'], 'ask'],
];

const branches = {repo: 'acme', branches: ['old', 'older']};

// [name, tool, arguments, expected]
const mcp = [
  ['cherry-pick-continue', 'cherry_pick', {repo: 'acme', continue: true}, 'allow'],
  ['cherry-pick-abort', 'cherry_pick', {repo: 'acme', abort: true}, 'allow'],
  ['cherry-pick-empty', 'cherry_pick', {}, 'allow'],
  ['cherry-pick-outside', 'cherry_pick', {repo: 'acme', abort: true, project: outside}, 'ask'],
  ['cherry-pick-relative-project', 'cherry_pick', {repo: 'acme', abort: true, project: '../acme'}, 'ask'],
  ['cherry-pick-config-outside', 'cherry_pick', {repo: 'acme', abort: true, config: '/outside/gate.yml'}, 'deny'],

  ['worktrees', 'worktree_remove', {paths: [one, two]}, 'allow'],
  ['worktrees-one-outside', 'worktree_remove', {paths: [one, '/outside/two']}, 'ask'],
  ['worktrees-one-sibling', 'worktree_remove', {paths: ['../acme-feature', two]}, 'ask'],
  ['worktrees-one-protected', 'worktree_remove', {paths: [one, '.git/worktrees/two']}, 'ask'],
  ['worktrees-malformed', 'worktree_remove', {paths: one}, 'ask'],
  ['worktrees-malformed-item', 'worktree_remove', {paths: [one, 42]}, 'ask'],
  ['worktrees-both-one-outside', 'worktree_remove', {path: one, paths: ['/outside/two']}, 'ask'],
  ['worktrees-discard', 'worktree_remove', {paths: [one, two], discard_changes: true}, 'allow'],
  ['worktrees-discard-branch', 'worktree_remove', {paths: [one, two], discard_changes: true, remove_branch: true}, 'allow'],
  ['worktrees-discard-one-outside', 'worktree_remove', {paths: [one, '/outside/two'], discard_changes: true}, 'ask'],
  ['worktrees-outside-project', 'worktree_remove', {paths: [one], project: outside}, 'ask'],
  ['worktree-single', 'worktree_remove', {path: one}, 'allow'],
  ['worktree-single-outside', 'worktree_remove', {path: '/outside/two'}, 'ask'],
  ['worktrees-preview', 'worktree_remove_preview', {paths: [one, two], discard_changes: true}, 'allow'],
  ['worktrees-preview-one-outside', 'worktree_remove_preview', {paths: [one, '/outside/two']}, 'ask'],
  ['worktrees-preview-malformed', 'worktree_remove_preview', {repo: 42, paths: 'src', session: null}, 'ask'],

  ['remote-force', 'branch_remove', {...branches, remote: 'origin', force: true}, 'ask'],
  ['remote-force-not-dry-run', 'branch_remove', {...branches, remote: 'origin', force: true, dry_run: false}, 'ask'],
  ['remote-force-dry-run', 'branch_remove', {...branches, remote: 'origin', force: true, dry_run: true}, 'allow'],
  ['remote-force-preview', 'branch_remove_preview', {...branches, remote: 'origin', force: true}, 'allow'],
  ['remote-unforced', 'branch_remove', {...branches, remote: 'origin'}, 'allow'],
  ['remote-force-false', 'branch_remove', {...branches, remote: 'origin', force: false}, 'allow'],
  ['local-force', 'branch_remove', {...branches, force: true}, 'allow'],
];

const binding = {gate: {transport: {type: 'defaults', pack: 'canonic/gate', integration: 'gate'}, agents: {codex: 'gate'}, packs: {'canonic/gate': 'gate'}}};

export const batchRemovalCases = {
  schema_version: 2,
  cases: [
    ...cli.map(([name, argv, expected]) => ({name: `cli-batch-${name}-recommended`, argv: ['gate', ...argv], expected})),
    ...mcp.map(([name, tool, args, expected]) => ({
      name: `mcp-batch-${name}-recommended`, mcp: binding,
      input: {kind: 'mcp', server: 'gate', tool, arguments: args, original_input: {}}, expected,
    })),
  ],
};
