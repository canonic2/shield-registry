// Independent expected decisions for Git's built-in help: a request that only
// prints help is Allow, and one that could run something keeps its decision.
const rows = [
  ['top', ['--help'], 'allow'],
  ['top-short', ['-h'], 'allow'],
  // The reported request.
  ['reflog-show', ['reflog', 'show', '--help'], 'allow'],
  ['reflog-show-no-pager', ['--no-pager', 'reflog', 'show', '--help'], 'allow'],
  ['reflog', ['reflog', '--help'], 'allow'],
  ['reflog-short', ['reflog', '-h'], 'allow'],
  ['reflog-expire', ['reflog', 'expire', '--help'], 'allow'],
  ['reflog-expire-short', ['reflog', 'expire', '-h'], 'allow'],
  ['reflog-delete', ['reflog', 'delete', '-h'], 'allow'],
  ['reflog-drop', ['reflog', 'drop', '--help'], 'allow'],
  ['clean', ['clean', '--help'], 'allow'],
  ['clean-short', ['clean', '-h'], 'allow'],
  ['gc', ['gc', '--help'], 'allow'],
  ['gc-short', ['gc', '-h'], 'allow'],
  ['filter-branch', ['filter-branch', '--help'], 'allow'],
  ['update-ref', ['update-ref', '--help'], 'allow'],
  ['credential', ['credential', '--help'], 'allow'],
  ['send-email', ['send-email', '--help'], 'allow'],
  ['shell', ['shell', '--help'], 'allow'],
  ['push', ['push', '--help'], 'allow'],
  ['log', ['log', '--help'], 'allow'],
  ['alias', ['acme', '--help'], 'allow'],
  ['submodule-deinit', ['submodule', 'deinit', '--help'], 'allow'],
  ['notes-remove', ['notes', 'remove', '--help'], 'allow'],
  ['refs-delete', ['refs', 'delete', '-h'], 'allow'],
  ['rerere-clear', ['rerere', 'clear', '-h'], 'allow'],
  ['maintenance-run', ['maintenance', 'run', '--help'], 'allow'],
  ['hook-run', ['hook', 'run', '-h'], 'allow'],
  ['topic-list', ['help'], 'allow'],
  ['topic', ['help', 'reflog'], 'allow'],
  ['topic-all', ['help', '--all'], 'allow'],
  ['topic-guides', ['help', '-g'], 'allow'],

  // Opens a browser.
  ['topic-web', ['help', '--web', 'reflog'], 'ask'],
  ['topic-web-short', ['help', '-w', 'reflog'], 'ask'],
  // The flag belongs to the program Git runs.
  ['foreach-program', ['submodule', 'foreach', 'ls', '--help'], 'ask'],
  ['bisect-run', ['bisect', 'run', '--help'], 'ask'],
  ['bisect-run-program', ['bisect', 'run', 'make', '--help'], 'ask'],
  ['hook-run-arguments', ['hook', 'run', 'pre-commit', '--', '--help'], 'ask'],
  ['filter-branch-program', ['filter-branch', '--tree-filter', 'ls', '--help'], 'ask'],
  // Help is not the whole request.
  ['reflog-expire-all', ['reflog', 'expire', '--all', '--help'], 'ask'],
  ['clean-trailing', ['clean', '--help', '-fdx'], 'ask'],
  // The commands themselves are unchanged.
  ['credential-store-get', ['credential-store', 'get', '--help'], 'deny'],
  ['reflog-expire-command', ['reflog', 'expire', '--all'], 'ask'],
  ['reflog-delete-command', ['reflog', 'delete', 'HEAD@{0}'], 'ask'],
  ['reflog-drop-command', ['reflog', 'drop', '--all'], 'ask'],
  ['reflog-option-first', ['reflog', '--all', 'expire'], 'ask'],
  // Reads a ref named like a subcommand.
  ['reflog-show-ref-named-expire', ['reflog', 'show', 'expire'], 'allow'],
  ['submodule-deinit-command', ['submodule', 'deinit', 'acme'], 'ask'],
  ['update-ref-command', ['update-ref', '-d', 'refs/heads/acme'], 'ask'],
  ['gui', ['gui', '-h'], 'ask'],
];

export const helpCases = {
  schema_version: 2,
  cases: rows.map(([name, args, expected]) => ({name: `help-${name}`, argv: ['git', ...args], expected})),
};
