// Independent expected decisions for Node 0.6.9 (issue #63). Turborepo task
// previews through a package manager are routine outside Strict: a bare
// `--graph` and a dry run that gives the Remote Cache no access. Running
// tasks, writing graph files, Git filters, other flags and environment that
// changes the binary or writes files keep review.
const profiles = ['loose', 'recommended', 'strict'];
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const dry = ['--filter=@example/app', '--dry=text', '--cache=local:r,remote:'];

export const nodeTurboPreviewRows = [
  // The reported graph request.
  ['graph-reported', ['yarn', 'turbo', 'run', 'lint', '--filter=@example/app', '--graph'], routine],
  ['graph-short-filter', ['yarn', 'turbo', 'run', 'lint', 'typecheck', '-F', '@example/app', '--graph'], routine],
  ['graph-no-filter', ['pnpm', 'turbo', 'run', 'build', '--graph'], routine],
  ['graph-flag-first', ['yarn', 'turbo', 'run', 'lint', '--graph', '--filter=./apps/*'], routine],
  ['graph-dependents-filter', ['yarn', 'turbo', 'run', 'test', '--filter=...@example/app', '--graph'], routine],
  ['graph-negated-filter', ['yarn', 'turbo', 'run', 'test', '--filter=!@example/docs', '--graph'], routine],
  ['graph-package-task', ['yarnpkg', 'turbo', 'run', 'web#lint', '--graph'], routine],
  ['graph-absolute-manager', ['/opt/homebrew/bin/yarn', 'turbo', 'run', 'lint', '--graph'], routine],
  ['graph-six-tasks', ['yarn', 'turbo', 'run', 'a', 'b', 'c', 'd', 'e', 'f', '--graph'], routine],
  ['graph-local-cache', ['yarn', 'turbo', 'run', 'lint', '--graph', '--cache=local:rw,remote:'], routine],
  // Dry runs with no access to the Remote Cache.
  ['dry-text', ['yarn', 'turbo', 'run', 'lint', 'typecheck', 'format:check', ...dry], routine],
  ['dry-json', ['yarn', 'turbo', 'run', 'lint', '--dry=json', '--cache=remote:,local:rw'], routine],
  ['dry-separate-values', ['pnpm', 'turbo', 'run', 'lint', '--dry', 'json', '--cache', 'local:,remote:'], routine],
  ['dry-bare', ['yarn', 'turbo', 'run', 'lint', '--dry', '--cache=local:r,remote:'], routine],
  // The reported dry run names no cache sources, so the Remote Cache may be used.
  ['dry-reported', ['yarn', 'turbo', 'run', 'lint', 'typecheck', 'format:check', '--filter=@example/app',
    '--dry=text'], review],
  ['dry-remote-read', ['yarn', 'turbo', 'run', 'lint', '--dry=json', '--cache=local:r,remote:r'], review],
  ['dry-remote-unnamed', ['yarn', 'turbo', 'run', 'lint', '--dry=json', '--cache=local:rw'], review],
  ['dry-remote-only', ['yarn', 'turbo', 'run', 'lint', '--dry=json', '--remote-only'], review],
  ['dry-repeated-cache', ['yarn', 'turbo', 'run', 'lint', ...dry, '--cache=local:r,remote:rw'], review],
  ['dry-unknown-mode', ['yarn', 'turbo', 'run', 'lint', '--dry=yaml', '--cache=local:r,remote:'], review],
  ['dry-run-alias', ['yarn', 'turbo', 'run', 'lint', '--dry-run=json', '--cache=local:r,remote:'], review],
  ['dry-summarize', ['yarn', 'turbo', 'run', 'lint', ...dry, '--summarize'], review],
  ['dry-and-graph', ['yarn', 'turbo', 'run', 'lint', ...dry, '--graph'], review],
  // Graph files and words that turbo could read as an output file.
  ['graph-file', ['yarn', 'turbo', 'run', 'lint', '--graph=graph.svg'], review],
  ['graph-separate-file', ['yarn', 'turbo', 'run', 'lint', '--graph', 'graph.html'], review],
  ['graph-before-task', ['yarn', 'turbo', 'run', '--graph', 'lint'], review],
  ['graph-delimiter', ['yarn', 'turbo', 'run', 'lint', '--graph', '--', '--fix'], review],
  // Execution and other turbo forms.
  ['run-tasks', ['yarn', 'turbo', 'run', 'lint', '--filter=@example/app'], review],
  ['task-shorthand', ['yarn', 'turbo', 'lint', '--graph'], review],
  ['seven-tasks', ['yarn', 'turbo', 'run', 'a', 'b', 'c', 'd', 'e', 'f', 'g', '--graph'], review],
  ['option-task-name', ['yarn', 'turbo', 'run', '-lint', '--graph'], review],
  ['git-filter', ['yarn', 'turbo', 'run', 'lint', '--filter=[HEAD^1]', '--graph'], review],
  ['git-range-filter', ['yarn', 'turbo', 'run', 'lint', '--filter=...[origin/main]', '--graph'], review],
  ['affected', ['yarn', 'turbo', 'run', 'lint', '--affected', '--graph'], review],
  ['cwd', ['yarn', 'turbo', 'run', 'lint', '--cwd=..', '--graph'], review],
  ['profile', ['yarn', 'turbo', 'run', 'lint', '--graph', '--profile=trace.json'], review],
  ['filter-as-option', ['yarn', 'turbo', 'run', 'lint', '--filter', '--graph'], review],
  ['direct-turbo', ['turbo', 'run', 'lint', '--graph'], review],
  ['metadata-retained', ['yarn', 'turbo', '--version'], routine],
  ['different-manager', ['yarn', 'turbo', 'run', 'lint', '--graph'], deny, {package_manager: 'npm'}],
];

const graph = 'yarn turbo run lint --filter=@example/app --graph';
export const nodeTurboPreviewShellRows = [
  ['shell-graph', graph, routine],
  ['shell-dry', `yarn turbo run lint ${dry.join(' ')}`, routine],
  ['binary-path', `TURBO_BINARY_PATH=./bin/turbo ${graph}`, review],
  ['download-local', `TURBO_DOWNLOAD_LOCAL_ENABLED=1 ${graph}`, review],
  ['log-file', `TURBO_LOG_FILE=1 ${graph}`, review],
  ['run-summary', `TURBO_RUN_SUMMARY=true yarn turbo run lint ${dry.join(' ')}`, review],
  ['trace', `TURBO_EXPERIMENTAL_TRACE=1 ${graph}`, review],
  ['node-preload', `NODE_OPTIONS=--require=./preload.cjs ${graph}`, review],
];

// The environment requirement needs a known environment, which shell inputs
// have (empty unless assigned inline) and bare argv fixtures do not.
const quote = word => /^[A-Za-z0-9_@/:.,=+#-]+$/.test(word) ? word : `'${word.replaceAll("'", "'\\''")}'`;

export const nodeTurboPreviewCases = {
  schema_version: 1,
  cases: [
    ...nodeTurboPreviewRows.map(([name, argv, decisions, variables]) => [name, argv.map(quote).join(' '), decisions, variables]),
    ...nodeTurboPreviewShellRows,
  ].flatMap(([name, source, decisions, variables]) => profiles.map((profile, index) => ({
    name: `turbo-preview-${name}-${profile}`, profile, expected: decisions[index], ...(variables && {variables}),
    input: {kind: 'shell', dialect: 'posix', dialect_version: null, source, original_input: {}},
  }))),
};
