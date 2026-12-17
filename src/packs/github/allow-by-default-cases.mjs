// Independent expected decisions for GitHub 0.11.28, in the order loose,
// recommended, strict.
const allow = ['allow', 'allow', 'allow'];
const open = ['allow', 'allow', 'ask'];
const account = ['allow', 'ask', 'ask'];
const ask = ['ask', 'ask', 'ask'];
const outside = ['ask', 'ask', 'deny'];
const deny = ['deny', 'deny', 'deny'];
const web = ['-R', 'acme/web'];
const query = text => ['api', 'graphql', '-f', `query=${text}`];

// [name, arguments, with the repository setting, without it]. Commands and
// options the pack has never heard of use made-up names.
export const requests = [
  // The reported request, and the other ways to read the same thing.
  ['rate-limit', ['api', 'rate_limit'], allow, open],
  ['rate-limit-slash', ['api', '/rate_limit'], allow, open],
  ['rate-limit-jq', ['api', 'rate_limit', '--jq', '.resources.core | {remaining, reset}'], allow, open],
  // Any endpoint, option or subcommand the pack doesn't name.
  ['api-user', ['api', 'user'], allow, open],
  ['api-meta', ['api', 'meta', '--cache', '1h'], allow, open],
  ['api-new-endpoint', ['api', 'acme_future_endpoint/7'], allow, open],
  ['api-new-option', ['api', 'rate_limit', '--acme-future'], allow, open],
  ['api-get-fields', ['api', '-X', 'GET', 'licenses', '-f', 'featured=true'], open, open],
  ['help-reference', ['help', 'reference'], open, open],
  ['help-group', ['cache', '--help'], open, open],
  ['pr-list-options', ['pr', 'list', ...web, '--state', 'merged', '--author', '@me', '--acme-future', 'x'], open, open],
  ['pr-list-qualifier', ['pr', 'list', ...web, '--search', 'linked:issue crash'], allow, allow],
  ['pr-status', ['pr', 'status', ...web], open, open],
  ['pr-checkout', ['pr', 'checkout', '12', ...web], open, open],
  ['issue-pin', ['issue', 'pin', '12', ...web], open, open],
  ['issue-comment-url-body', ['issue', 'comment', '12', ...web, '--body', 'https://example.com/log'], open, open],
  ['run-cancel', ['run', 'cancel', '42', ...web], open, open],
  ['run-view-job', ['run', 'view', ...web, '--job', '42', '--log-failed'], open, open],
  ['cache-list', ['cache', 'list', ...web, '--key', 'npm'], open, open],
  ['secret-list', ['secret', 'list', ...web], open, open],
  ['ruleset-check', ['ruleset', 'check', 'main', ...web], open, open],
  ['project-view', ['project', 'item-edit', '--id', 'x', '--text', 'y'], open, open],
  ['extension-list', ['extension', 'list'], open, open],
  ['new-subcommand', ['issue', 'acme-future', '12', ...web], open, open],

  ['pr-list-lowercase-or', ['pr', 'list', ...web, '--search', 'retry or timeout'], allow, allow],
  ['api-help', ['api', '--help'], allow, allow],
  ['search-public', ['search', 'repos', 'parser', '--visibility=public'], allow, allow],

  // 1. Repositories outside the setting.
  ['list-unlisted', ['pr', 'list', '-R', 'example/upstream', '--acme-future'], deny, open],
  ['cache-unlisted', ['cache', 'list', '--repo=example/upstream'], deny, open],
  ['list-checkout', ['pr', 'status'], deny, open],
  ['view-url-unlisted', ['pr', 'view', 'https://github.com/example/upstream/pull/1', ...web], deny, open],
  ['comment-url-unlisted', ['issue', 'comment', 'https://github.com/example/upstream/issues/1', ...web, '--body', 'x'], deny, open],
  ['view-url-listed', ['pr', 'view', 'https://github.com/acme/web/pull/1'], open, open],
  ['repo-view-listed', ['repo', 'view', 'acme/web'], open, open],
  ['repo-view-unlisted', ['repo', 'view', 'example/upstream'], deny, open],
  ['label-clone-unlisted', ['label', 'clone', 'example/upstream', ...web], deny, open],
  ['search-widened', ['issue', 'list', ...web, '--search', 'crash repo:example/upstream'], deny, allow],
  ['api-unlisted', ['api', 'repos/example/upstream/issues'], deny, open],
  ['api-unlisted-slash', ['api', '/repos/example/upstream/issues'], deny, open],
  ['api-unlisted-new-option', ['api', 'repos/example/upstream/issues', '--acme-future'], deny, open],
  ['api-unlisted-case', ['api', 'Repos/example/upstream/issues'], deny, open],
  ['api-unlisted-url', ['api', 'https://api.github.com/repos/example/upstream'], deny, open],
  ['api-climb', ['api', 'rate_limit/../repos/example/upstream'], deny, open],
  ['api-climb-escaped', ['api', 'rate_limit/%2e%2e/repos/example/upstream'], deny, open],
  ['api-placeholder', ['api', 'repos/{owner}/{repo}/issues'], deny, open],
  ['api-listed-slash', ['api', '/repos/acme/web/issues'], allow, open],
  ['api-listed-query', ['api', 'repos/acme/web?x=1'], allow, open],
  ['graphql-unlisted', query('{repository(owner:"example",name:"upstream"){id}}'), deny, allow],
  ['graphql-listed', query('{repository(owner:"acme",name:"web"){id}}'), allow, allow],
  ['graphql-viewer', query('{viewer{login}}'), outside, allow],
  ['graphql-rate-limit', query('{rateLimit{remaining}}'), outside, allow],
  // Reads across the whole account.
  ['api-account-repos', ['api', 'user/repos'], outside, open],
  ['api-org-repos', ['api', 'orgs/example/repos', '--paginate'], outside, open],
  ['api-repository-id', ['api', 'repositories/42'], outside, open],
  ['api-search', ['api', 'search/issues?q=crash'], outside, open],
  ['api-notifications', ['api', 'notifications'], outside, open],
  ['status', ['status'], outside, open],
  ['repo-list', ['repo', 'list'], outside, open],

  // 2. Credentials.
  ['auth-token', ['auth', 'token'], deny, deny],
  ['auth-show-token', ['auth', 'status', '--show-token'], deny, deny],
  ['auth-git-credential', ['auth', 'git-credential', 'get'], deny, deny],

  // 3. Known medium risk.
  ['api-delete', ['api', 'user/keys/1', '-X', 'DELETE'], ask, ask],
  ['api-delete-attached', ['api', 'user/keys/1', '-XDELETE'], ask, ask],
  ['api-delete-cluster', ['api', '-iXDELETE', 'user/keys/1'], ask, ask],
  ['api-delete-equals', ['api', '--method=DELETE', 'user/keys/1'], ask, ask],
  ['api-delete-after-get', ['api', 'user/keys/1', '-X', 'GET', '--method', 'DELETE'], ask, ask],
  ['api-delete-unknown-cluster', ['api', 'user/keys/1', '-zXDELETE'], ask, ask],
  ['api-delete-new-option', ['api', 'user/keys/1', '--acme-future', '-X', 'DELETE'], ask, ask],
  ['api-delete-listed', ['api', 'repos/acme/web', '-XDELETE'], ask, ask],
  ['api-field', ['api', 'gists', '-f', 'description=x'], ask, ask],
  ['api-field-attached', ['api', 'gists', '-fdescription=x'], ask, ask],
  ['api-field-equals', ['api', 'gists', '--raw-field=description=x'], ask, ask],
  ['api-input', ['api', 'gists', '--input', 'body.json'], ask, ask],
  ['api-get-file-field', ['api', '-X', 'GET', 'licenses', '-F', 'q=@secret.txt'], ask, ask],
  ['api-header', ['api', 'rate_limit', '-H', 'X-HTTP-Method-Override: DELETE'], ask, ask],
  ['api-other-host', ['api', 'rate_limit', '--hostname', 'github.example.com'], ask, ask],
  ['api-environment', ['api', 'rate_limit', '--jq', 'env'], ask, ask],
  ['cache-environment', ['cache', 'list', ...web, '--json', 'id', '--jq', '$ENV.GH_TOKEN'], ask, ask],
  ['graphql-unknown-mutation', query('mutation{createIssue(input:{repositoryId:"x",title:"y"}){issue{id}}}'), ask, ask],
  ['auth-login', ['auth', 'login'], account, account],
  ['secret-set', ['secret', 'set', 'TOKEN', ...web, '--body', 'x'], account, account],
  ['alias-set', ['alias', 'set', 'x', '!sh'], account, account],
  ['extension-install', ['extension', 'install', 'example/gh-acme'], account, account],
  ['extension-run', ['acme-extension', 'run'], ask, ask],
  ['copilot', ['copilot', '-p', 'fix it'], ask, ask],
  ['codespace-ssh', ['codespace', 'ssh', '-c', 'x', 'ls'], ask, ask],
  ['repo-create', ['repo', 'create', 'acme/new', '--public'], ask, ask],
  ['release-create', ['release', 'create', 'v1.0.0', ...web], ask, ask],
  ['release-create-leading', [...web, 'release', 'create', 'v1.0.0'], ask, ask],
  ['release-download-new-option', ['release', 'download', 'v1', ...web, '--acme-future', '--dir', '/example/outside'], ask, ask],
  ['workflow-run', ['workflow', 'run', 'deploy.yml', ...web], ask, ask],
  ['gist-create', ['gist', 'create', 'notes.txt', '--public'], ask, ask],
  ['pr-review', ['pr', 'review', '12', ...web, '--approve'], ask, ask],
  ['pr-merge-option', ['pr', 'merge', '12', ...web, '--acme-future'], ['allow', 'ask', 'ask'], ['allow', 'ask', 'ask']],
  ['pr-close-delete', ['pr', 'close', '12', ...web, '--delete-branch', '--acme-future'], outside, outside],
  ['repo-delete', ['repo', 'delete', 'acme/web', '--yes'], outside, outside],
];

const rows = (group, variables, column) => ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  requests.map(row => ({name: `default-${group}-${row[0]}-${profile}`, profile, argv: ['gh', ...row[1]],
    ...(variables ? {variables} : {}), expected: row[column][index]})));

export const allowByDefaultCases = {schema_version: 1, cases: [
  ...rows('scoped', {repository: ['acme/web', 'acme/web-internal']}, 2),
  ...rows('open', undefined, 3),
]};

// Retained rows that change on purpose, by reason. Every other retained row
// keeps its published decision.
const names = text => text.trim().split(/\s+/);
export const families = [
  // Plain reads of any REST endpoint, and routine commands in forms the pack
  // didn't list. Nothing limits the repository here.
  {decision: open, rows: names(`
    unscoped-rest-pull-comments unscoped-rest-pull-reviews unscoped-rest-issue-comments unscoped-rest-explicit-get
    unscoped-rest-method-equals-get unscoped-rest-query-and-suffix unscoped-rest-leading-slash unscoped-rest-repository-root
    unscoped-rest-sibling-name unscoped-rest-dot-segments unscoped-rest-percent-escape unscoped-rest-inner-placeholder
    unscoped-rest-two-endpoints unscoped-rest-jq unscoped-rest-get-with-field unscoped-rest-other-repository
    unscoped-rest-placeholders unscoped-rest-full-url unscoped-rest-header unscoped-api-bare unscoped-api-run-jq
    unscoped-api-run-template unscoped-api-other-repository-jq unscoped-review-cache unscoped-review-preview
    unscoped-review-unknown-option unscoped-rest-observed-explicit-host unscoped-rest-explicit-host-equals
    unscoped-rest-explicit-host-after-endpoint unscoped-rest-explicit-host-get unscoped-rest-explicit-host-other-repository
    unscoped-read-values-api-repository unscoped-read-values-api-repository-fork-jq unscoped-read-values-api-repository-other
    unscoped-read-values-api-repository-longer-name unscoped-read-values-api-repository-options-first
    unscoped-read-values-api-repository-as-value maintenance-open-api maintenance-open-unlisted-reads-api
    unscoped-code-search maintenance-open-search maintenance-open-unlisted-reads-search unscoped-local-help-topic
    unscoped-leading-repository-unlisted unscoped-leading-repository-jq unscoped-issue-comment-url unscoped-pr-create-fill
    unscoped-pr-edit-unlisted-other-repository unscoped-target-url-issue-comment unscoped-run-view-other-target
    unscoped-run-view-missing-filter unscoped-workflow-watch-implicit-run unscoped-workflow-watch-url-run
    unscoped-workflow-watch-extra-run unscoped-workflow-watch-zero-run unscoped-workflow-watch-zero-interval
    unscoped-workflow-watch-negative-interval unscoped-workflow-watch-malformed-interval unscoped-workflow-watch-missing-interval
    unscoped-workflow-watch-unknown-option unscoped-workflow-watch-repository-after-separator
    unscoped-workflow-watch-view-with-watch-option unscoped-workflow-watch-rerun run-rerun-without-setting
    unscoped-issue-label-batch unscoped-issue-label-batch-options-first unscoped-issue-label-repository-before-command
    unscoped-issue-label-batch-interleaved unscoped-issue-label-other-repository
    unscoped-issue-label-conflicting-repository-attached-value unscoped-issue-label-conflicting-repository
    unscoped-issue-label-other-repository-url unscoped-issue-label-implicit-repository unscoped-issue-label-without-label
    unscoped-issue-label-other-edits unscoped-issue-label-missing-label-value unscoped-issue-label-pull-request
    pr-ready-ready-unscoped pr-ready-undo-unscoped pr-ready-options-first-unscoped pr-ready-other-repository-unscoped
    pr-ready-conflicting-repository-unscoped pr-ready-implicit-repository-unscoped pr-ready-implicit-pr-unscoped
    pr-ready-url-unscoped pr-ready-branch-unscoped pr-ready-two-prs-unscoped pr-ready-unknown-option-unscoped
    pr-ready-issue-ready-unscoped pr-ready-release-ready-unscoped`)},
  // The same, in a listed repository.
  {decision: open, rows: names(`
    scoped-rest-get-with-field scoped-leading-repository-jq scoped-leading-repository-unlisted scoped-pr-create-fill
    scoped-pr-view-fork-head view-expression-owner-branch-operand view-expression-leading-repository-slice
    scoped-pr-list-unlisted-label-colon scoped-workflow-view scoped-target-url-pr-view-web scoped-run-view-missing-filter
    scoped-local-help-topic local-help-api-topic-extra-operand-scoped local-help-issue-edit-topic-extra-flag-scoped
    local-help-unknown-topic-scoped local-help-issue-edit-listed-repository-scoped label-search-extra-operand
    scoped-workflow-watch-implicit-run scoped-workflow-watch-url-run scoped-workflow-watch-extra-run
    scoped-workflow-watch-zero-run scoped-workflow-watch-zero-interval scoped-workflow-watch-negative-interval
    scoped-workflow-watch-malformed-interval scoped-workflow-watch-missing-interval scoped-workflow-watch-unknown-option
    scoped-workflow-watch-view-with-watch-option scoped-issue-label-repository-before-command scoped-issue-label-other-edits
    scoped-issue-label-missing-label-value scoped-issue-label-pull-request pr-ready-implicit-pr-scoped pr-ready-branch-scoped
    pr-ready-two-prs-scoped pr-ready-unknown-option-scoped pr-ready-issue-ready-scoped pr-ready-release-ready-scoped
    run-rerun-missing-id run-rerun-extra-id run-rerun-zero-id run-rerun-url-id run-rerun-job run-rerun-debug
    search-words-lowercase-or search-words-capitalized-or`)},
  // Reads Strict also allows once the repository checks pass.
  {decision: allow, rows: names(`
    scoped-rest-leading-slash scoped-api-bare scoped-review-cache scoped-review-preview search-qualifiers-capitalized-name
    search-qualifiers-unknown-qualifier search-qualifiers-unknown-in-value search-qualifiers-unknown-is-value
    search-qualifiers-empty-value search-qualifiers-or`)},
  // Named reviews that the closed lists refused first.
  {decision: account, rows: names('scoped-merge-delete-short scoped-repo-rename scoped-secret-set')},
  {decision: outside, rows: names('scoped-repo-delete scoped-release-delete')},
  // Reads across the account, and GraphQL roots that name no repository.
  {decision: outside, rows: names(`
    scoped-api scoped-graphql-alias scoped-graphql-opaque-node scoped-root-alias-viewer scoped-root-sibling-viewer
    scoped-root-sibling-search scoped-root-reused-fragment scoped-root-missing-name maintenance-unlisted-other-endpoint
    maintenance-unlisted-reads-other-endpoint`)},
  // API writes, other hosts, unreadable GraphQL, extensions and downloads
  // without a checked destination ask, as they do without the setting.
  {decision: ask, rows: names(`
    scoped-unknown local-help-unknown-command-scoped maintenance-scoped-help-extension local-help-api-method-scoped
    scoped-graphql-named-write scoped-graphql-duplicate-argument scoped-graphql-cycle scoped-graphql-missing-fragment
    scoped-graphql-unknown-directive scoped-graphql-cursor-escape scoped-graphql-duplicate-query scoped-graphql-file-input
    scoped-graphql-other-host scoped-graphql-output-expression scoped-graphql-review-lines-paginate-undeclared
    scoped-graphql-input-only scoped-root-mutation scoped-root-selected-mutation scoped-review-other-host
    scoped-review-duplicate-host scoped-review-missing-input scoped-review-endpoint-in-body scoped-rest-host-missing-value
    scoped-other-host job-log-other-host scoped-release-download-tag-url scoped-release-download-unknown-option
    scoped-release-download-two-tags`)},
  {decision: ask, rows: ['scoped', 'scoped-ask', 'scoped-profile'].flatMap(group => [
    ...names('unlisted listed-and-unlisted undeclared-input missing-input duplicate-input-key list-input object-variable payload-repository paginate')
      .map(name => `${group}-mutation-${name}`),
    ...names('malformed missing-id extra-input unlisted-payload-field unlisted-mutation mixed-with-unlisted').map(name => `${group}-${name}`)])},
];
const changes = new Map(families.flatMap(({decision, rows}) => rows.map(name => [name, decision])));
const profiles = ['loose', 'recommended', 'strict'];

/** The new decision of a retained row, or undefined to keep it. */
export function changedDecision({name}) {
  const [, base, profile] = /^(.*)-(loose|recommended|strict)$/.exec(name) ?? [];
  return changes.get(base)?.[profiles.indexOf(profile)];
}
