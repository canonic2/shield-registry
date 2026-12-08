// Independent expected decisions for GitHub 0.11.23. The release adds Codex
// prefixes to `gh` commands Shield allows in Recommended; a prefix changes only
// where Codex runs a command, never Shield's decision. Rows with decisions are
// published fixtures; rows without are compared with 0.11.22 in the test.
const everywhere = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const repo = ['-R', 'acme/widgets'];
const other = ['-R', 'acme/other'];
const sha = 'a131abfe9ed3e6412fd9c032f65577fd467e2734';

// [name, gh arguments, decisions in loose/recommended/strict or null, the rule that
// must apply or null, whether the repository setting lists acme/widgets]
export const prefixRows = [
  // Listings and views allowed in every profile.
  ['release-list-plain', ['release', 'list'], everywhere, 'release-list'],
  ['release-list-repo-json-limit', ['release', 'list', ...repo, '--limit', '40', '--json', 'tagName,isDraft,isPrerelease,publishedAt'], everywhere, 'release-list'],
  ['release-list-repo-equals', ['release', 'list', '--repo=acme/widgets', '-L', '5'], everywhere, 'release-list'],
  ['release-list-leading-repo', ['-R', 'acme/widgets', 'release', 'list', '--exclude-drafts'], everywhere, 'release-list'],
  ['release-list-listed-repository', ['release', 'list', ...repo, '--limit', '10'], everywhere, 'release-list', true],
  ['release-list-unlisted-repository', ['release', 'list', ...other], deny, null, true],
  ['run-list-plain', ['run', 'list'], everywhere, 'run-workflow-list'],
  ['run-list-long-filters', ['run', 'list', ...repo, '--workflow', 'ci.yml', '--branch', 'main', '--status', 'failure', '--event', 'push', '--user', 'octocat', '--limit', '8', '--json', 'databaseId,headSha,status,conclusion,url'], everywhere, 'run-workflow-list'],
  ['run-list-listed-repository', ['run', 'list', ...repo, '--workflow', 'ci.yml', '-L', '8'], everywhere, 'run-workflow-list', true],
  ['run-list-unlisted-repository', ['run', 'list', ...other, '--workflow', 'ci.yml'], deny, null, true],
  ['workflow-list', ['workflow', 'list', ...repo, '--all', '--json', 'name,state'], everywhere, 'run-workflow-list'],
  ['run-view-reported', ['run', 'view', '47874107741', ...repo, '--json', 'status,conclusion,jobs,url', '--jq',
    '{status,conclusion,url,jobs:[.jobs[]|{name,status,conclusion}]}'], everywhere, 'run-view'],
  ['run-view-log-failed', ['run', 'view', '12345', ...repo, '--log-failed'], everywhere, 'run-view'],
  ['run-view-job-attempt', ['run', 'view', '12345', ...repo, '--job', '678', '--attempt', '2', '--exit-status'], everywhere, 'run-view'],
  ['run-view-template', ['run', 'view', '12345', ...repo, '--json', 'url', '-t', '{{.url}}'], everywhere, 'run-view'],
  ['run-view-listed-repository', ['run', 'view', '12345', ...repo, '--json', 'status'], everywhere, 'run-view', true],
  ['run-view-unlisted-repository', ['run', 'view', '12345', ...other, '--json', 'status'], deny, null, true],
  ['run-watch', ['run', 'watch', '12345', ...repo, '--exit-status', '--compact'], everywhere, 'run-watch'],
  ['repo-view', ['repo', 'view', ...repo, '--json', 'name,defaultBranchRef'], everywhere, 'repo-view'],
  ['pr-checks', ['pr', 'checks', '12', ...repo, '--required'], everywhere, 'pr-diff-checks'],
  ['pr-diff', ['pr', 'diff', '12', ...repo, '--name-only'], everywhere, 'pr-diff-checks'],
  ['project-view', ['project', 'view', '3', '--owner', 'acme', '--format', 'json'], everywhere, 'project-view'],
  ['project-list', ['project', 'list', '--owner', 'acme', '--limit', '20'], everywhere, 'project-list'],
  ['project-item-list', ['project', 'item-list', '3', '--owner', 'acme', '--limit', '50'], everywhere, 'project-items-fields'],
  ['project-field-list', ['project', 'field-list', '3', '--owner', 'acme'], everywhere, 'project-items-fields'],
  ['auth-status', ['auth', 'status'], everywhere, 'auth-status'],
  ['auth-status-hostname', ['auth', 'status', '--hostname', 'github.com', '--active'], everywhere, 'auth-status'],
  ['search-repos', ['search', 'repos', 'permission', 'packs', '--limit', '5'], null, null],

  // Writes export a prefix only through their scoped copies, with the repository
  // setting. Their decisions are unchanged: routine outside Strict.
  ['issue-create-listed', ['issue', 'create', ...repo, '--title', 'Flaky test', '--body', 'Seen twice.'], routine, 'issue-pr-create-codex-prefix', true],
  ['pr-create-listed', ['pr', 'create', ...repo, '--title', 'Fix', '--body-file', 'body.md', '--draft'], routine, 'issue-pr-create-codex-prefix', true],
  ['pr-comment-listed', ['pr', 'comment', '12', ...repo, '--body', 'Looks good.'], routine, 'issue-pr-change-codex-prefix', true],
  ['issue-edit-listed', ['issue', 'edit', '7', ...repo, '--add-label', 'bug'], routine, 'issue-pr-change-codex-prefix', true],
  ['issue-close-listed', ['issue', 'close', '7', ...repo, '--comment', 'Done.'], routine, 'issue-pr-change-codex-prefix', true],
  ['pr-reopen-listed', ['pr', 'reopen', '12', ...repo], routine, 'issue-pr-change-codex-prefix', true],
  ['pr-ready-listed', ['pr', 'ready', '12', ...repo], routine, 'pr-ready-codex-prefix', true],
  ['run-rerun-listed', ['run', 'rerun', '12345', ...repo, '--failed'], routine, 'run-rerun-codex-prefix', true],
  ['issue-create-unlisted', ['issue', 'create', ...other, '--title', 'x', '--body', 'y'], deny, null, true],
  ['pr-comment-unlisted', ['pr', 'comment', '12', ...other, '--body', 'x'], deny, null, true],
  ['run-rerun-unlisted', ['run', 'rerun', '12345', ...other], deny, null, true],
  // Without the repository setting the copies are inactive; the source rules decide.
  ['issue-create-unscoped', ['issue', 'create', ...repo, '--title', 'Flaky test', '--body', 'Seen twice.'], routine, 'issue-pr-create'],
  ['pr-comment-unscoped', ['pr', 'comment', '12', ...repo, '--body', 'Looks good.'], routine, 'issue-pr-change'],
  ['pr-ready-unscoped', ['pr', 'ready', '12', ...repo], null, null],
  ['run-rerun-unscoped', ['run', 'rerun', '12345', ...repo], null, null],

  // Covered by a prefix but decided by another rule; compared with 0.11.22.
  ['run-list-commit', ['run', 'list', ...repo, '--workflow', 'ci.yml', '--commit', sha, '--limit', '8', '--json', 'databaseId,headSha,status,conclusion,url'], routine, null],
  ['run-list-commit-listed-repository', ['run', 'list', ...repo, '--commit', sha], routine, null, true],
  ['release-view', ['release', 'view', 'v1.0.0', ...repo], null, null],
  ['workflow-view', ['workflow', 'view', 'ci.yml', ...repo], null, null],
  ['repo-list', ['repo', 'list', 'acme', '--limit', '10'], null, null],
  ['release-download-dir', ['release', 'download', 'v1.0.0', ...repo, '-D', 'dist'], null, null],
  ['release-download-stdout', ['release', 'download', 'v1.0.0', ...repo, '-p', 'notes.txt', '-O', '-'], null, null],
  ['run-list-jq-env', ['run', 'list', ...repo, '--json', 'url', '--jq', 'env.GH_TOKEN'], null, null],
  ['run-view-jq-env', ['run', 'view', '12345', ...repo, '--json', 'url', '--jq', '$ENV.GH_TOKEN'], null, null],
  ['run-view-template-env', ['run', 'view', '12345', ...repo, '--json', 'url', '--template', '{{env "GH_TOKEN"}}'], null, null],
  ['run-view-web', ['run', 'view', '12345', ...repo, '--web'], null, null],
  ['run-view-named-run', ['run', 'view', 'ci', ...repo], null, null],
  ['pr-checks-watch', ['pr', 'checks', '12', ...repo, '--watch'], null, null],
  ['auth-token', ['auth', 'token'], null, null],
  ['pr-merge', ['pr', 'merge', '12', ...repo, '--squash'], null, null],
  ['pr-merge-listed', ['pr', 'merge', '12', ...repo, '--squash'], null, null, true],
  ['release-delete', ['release', 'delete', 'v1.0.0', ...repo, '--yes'], null, null],
  ['run-cancel', ['run', 'cancel', '12345', ...repo], null, null],
  ['workflow-run', ['workflow', 'run', 'ci.yml', ...repo], null, null],
  ['api-repo', ['api', 'repos/acme/widgets'], null, null],
];

const profiles = ['loose', 'recommended', 'strict'];
const scoped = {repository: ['acme/widgets']};

export function prefixCase([name, args, , , repository], profile, expected) {
  return {name: `${name}-${profile}`, profile, argv: ['gh', ...args], ...(repository ? {variables: scoped} : {}), expected};
}

export const githubCodexPrefixCases = {
  schema_version: 1,
  cases: profiles.flatMap((profile, index) => prefixRows
    .filter(([, , decisions]) => decisions)
    .map(row => prefixCase(row, profile, row[2][index]))),
};
