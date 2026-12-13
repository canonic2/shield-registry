// Independent expected decisions for GitHub 0.11.26, in the order loose,
// recommended, strict.
const allow = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const ask = ['ask', 'ask', 'ask'];
const destructive = ['ask', 'ask', 'deny'];
const deny = ['deny', 'deny', 'deny'];
const web = ['-R', 'acme/web'];
const contents = 'repos/acme/web/contents/CHANGELOG.md?ref=main';
const upstream = 'repos/example/upstream/contents/src?ref=main';
const label = name => `repos/acme/web/labels/${name}`;
const recolor = ['--method', 'PATCH', '-f', 'color=1d76db'];

// With the setting: acme/web and acme/web-internal are listed.
export const scopedRows = [
  // Search (#93)
  ['search-code', ['search', 'code', '--repo', 'acme/web', 'parse', '--json', 'path'], allow],
  ['search-code-extension', ['search', 'code', 'parse config', ...web, '--extension', 'rs', '-L', '5'], allow],
  ['search-issues', ['search', 'issues', 'crash', ...web, '--state', 'open', '--label', 'good first issue'], allow],
  ['search-prs', ['search', 'prs', '--repo=acme/web', '--merged', '--author', '@me'], allow],
  ['search-commits', ['search', 'commits', 'fix', ...web, '--author-date', '>2026-01-01'], allow],
  ['search-two-listed', ['search', 'issues', 'crash', ...web, '-R', 'acme/web-internal'], allow],
  ['search-qualifier', ['search', 'issues', 'is:open label:bug', ...web], allow],
  ['search-negated', ['search', 'issues', ...web, '--', 'crash', '-label:bug'], allow],
  ['search-unscoped', ['search', 'code', 'parse'], deny],
  ['search-unlisted', ['search', 'code', 'parse', '-R', 'example/upstream'], deny],
  ['search-mixed', ['search', 'code', 'parse', ...web, '-R', 'example/upstream'], deny],
  ['search-comma', ['search', 'code', 'parse', '-R', 'acme/web,example/upstream'], deny],
  ['search-attached', ['search', 'code', 'parse', ...web, '-Rexample/upstream'], deny],
  ['search-owner', ['search', 'code', 'parse', ...web, '--owner', 'example'], deny],
  ['search-repo-qualifier', ['search', 'issues', 'crash repo:example/upstream', ...web], deny],
  ['search-user-qualifier', ['search', 'issues', 'crash', 'USER:example', ...web], deny],
  ['search-qualifier-in-option', ['search', 'issues', ...web, '--label', 'bug org:example'], deny],
  ['search-or', ['search', 'issues', 'crash', 'OR', 'hang', ...web], deny],
  ['search-open-quote', ['search', 'issues', 'crash "', ...web], deny],
  ['search-scope-after-separator', ['search', 'code', '--', 'parse', ...web], deny],
  ['search-environment', ['search', 'code', 'parse', ...web, '--json', 'path', '--jq', 'env'], ask],
  // Accept media types (#94)
  ['accept-raw', ['api', contents, '-H', 'Accept: application/vnd.github.raw'], allow],
  ['accept-version', ['api', contents, '--header', 'accept:application/vnd.github.v3.raw+json'], allow],
  ['accept-json', ['api', 'repos/acme/web', '-H', 'Accept: application/json'], allow],
  ['accept-other-type', ['api', contents, '-H', 'Accept: text/html'], ask],
  ['authorization', ['api', contents, '-H', 'Authorization: token example'], ask],
  ['accept-and-override', ['api', contents, '-H', 'Accept: application/json', '-H', 'X-HTTP-Method-Override: DELETE'], ask],
  ['accept-injection', ['api', contents, '-H', 'Accept: application/json\r\nX-HTTP-Method-Override: DELETE'], ask],
  ['accept-unlisted', ['api', upstream, '-H', 'Accept: application/vnd.github.raw'], deny],
  ['accept-write', ['api', contents, '-X', 'DELETE', '-H', 'Accept: application/json'], ask],
  // Labels (#89)
  ['label-color', ['label', 'edit', 'product: tools', ...web, '--color', '1d76db'], routine],
  ['label-description', ['label', 'edit', 'bug', '--description', 'A defect', '--repo=acme/web'], routine],
  ['label-create', ['label', 'create', 'bug', ...web, '-c', 'ff0000', '--force'], routine],
  ['label-leading-repository', ['label', ...web, 'edit', 'bug', '-c', 'ff0000'], routine],
  ['label-rename', ['label', 'edit', 'bug', ...web, '--name', 'defect'], ask],
  ['label-rename-and-color', ['label', 'edit', 'bug', ...web, '-c', 'ff0000', '-n', 'defect'], ask],
  ['label-delete', ['label', 'delete', 'bug', ...web, '--yes'], destructive],
  ['label-list', ['label', 'list', ...web, '--search', 'area: hub'], routine],
  ['label-unlisted', ['label', 'edit', 'bug', '-R', 'example/upstream', '--color', '1d76db'], deny],
  ['label-mixed', ['label', 'edit', 'bug', ...web, '-R', 'example/upstream', '--color', '1d76db'], deny],
  ['label-no-repository', ['label', 'edit', 'bug', '--color', '1d76db'], deny],
  ['label-delete-no-repository', ['label', 'delete', 'bug', '--yes'], deny],
  ['label-clone', ['label', 'clone', 'example/upstream', ...web], deny],
  // Transfers (#89)
  ['transfer', ['issue', 'transfer', '461', 'acme/web-internal', ...web], ask],
  ['transfer-leading', ['issue', 'transfer', ...web, '461', 'acme/web-internal'], ask],
  ['transfer-between', ['issue', 'transfer', '461', '--repo', 'acme/web', 'acme/web-internal'], ask],
  ['transfer-before-command', [...web, 'issue', 'transfer', '461', 'acme/web-internal'], ask],
  ['transfer-unlisted-destination', ['issue', 'transfer', '461', 'example/upstream', ...web], deny],
  ['transfer-unlisted-source', ['issue', 'transfer', '461', 'acme/web', '-R', 'example/upstream'], deny],
  ['transfer-no-source', ['issue', 'transfer', '461', 'acme/web'], deny],
  ['transfer-url', ['issue', 'transfer', 'https://github.com/example/upstream/issues/1', 'acme/web', ...web], deny],
  ['transfer-partial-name', ['issue', 'transfer', '461', 'acme/web-other', ...web], deny],
  // Label names in REST paths (#89)
  ['label-path-space', ['api', label('product:%20tools'), ...recolor], ask],
  ['label-path-plain', ['api', label('bug'), ...recolor], ask],
  ['label-path-read', ['api', label('product:%20tools')], allow],
  ['label-path-dots', ['api', label('%2e%2e'), ...recolor], deny],
  ['label-path-slash', ['api', label('a%2Fb'), ...recolor], deny],
  ['label-path-other-escape', ['api', label('a%3Fb'), ...recolor], deny],
  ['label-path-dot-segment', ['api', label('..'), ...recolor], deny],
  ['label-path-escape-earlier', ['api', 'repos/acme/web/contents/a%20b/labels/bug', ...recolor], deny],
  ['label-path-segment-after', ['api', label('a%20b/..'), ...recolor], deny],
  ['contents-path-space', ['api', 'repos/acme/web/contents/a%20b'], deny],
  // Moved gates keep their decisions.
  ['merge', ['pr', 'merge', '12', ...web, '--squash'], ['allow', 'ask', 'ask']],
  ['merge-unlisted', ['pr', 'merge', '12', '-R', 'example/upstream'], deny],
  ['merge-url', ['pr', 'merge', 'https://github.com/example/upstream/pull/1', ...web], deny],
  ['issue-delete', ['issue', 'delete', '12', ...web, '--yes'], destructive],
  ['issue-delete-unlisted', ['issue', 'delete', '12', '-R', 'example/upstream'], deny],
  // Local help
  ['help-search', ['search', 'code', '--help'], allow],
  ['help-label', ['label', 'edit', '--help'], allow],
  ['help-transfer', ['issue', 'transfer', '-h'], allow],
  ['help-view', ['pr', 'view', '--help'], allow],
  ['help-run', ['run', 'download', '--help'], allow],
  ['help-release', ['release', 'create', '--help'], allow],
  ['help-extension', ['example-extension', 'run', '--help'], deny],
  ['help-with-operand', ['label', 'edit', 'bug', '--help'], deny],
];

// An unlisted repository (#91): the decisions with unlisted_reads off and on.
export const unlistedRows = [
  ['contents', ['api', upstream], deny, destructive],
  ['repository', ['api', 'repos/example/upstream'], deny, destructive],
  ['jq', ['api', upstream, '--jq', '.[].name', '--hostname', 'github.com'], deny, destructive],
  ['method-get', ['api', upstream, '-X', 'GET'], deny, deny],
  ['delete', ['api', upstream, '-X', 'DELETE'], deny, deny],
  ['field', ['api', upstream, '-f', 'a=b'], deny, deny],
  ['body', ['api', 'repos/example/upstream', '--input', 'body.json'], deny, deny],
  ['header', ['api', upstream, '-H', 'Accept: application/vnd.github.raw'], deny, deny],
  ['paginate', ['api', 'repos/example/upstream/issues', '--paginate'], deny, deny],
  ['environment', ['api', upstream, '--jq', 'env'], deny, deny],
  ['other-host', ['api', upstream, '--hostname', 'github.example.com'], deny, deny],
  ['traversal', ['api', 'repos/example/upstream/../../../user'], deny, deny],
  ['placeholder', ['api', 'repos/{owner}/{repo}/issues'], deny, deny],
  ['missing-name', ['api', 'repos/example'], deny, deny],
  ['other-endpoint', ['api', 'user/repos'], deny, deny],
  ['two-endpoints', ['api', upstream, contents], deny, deny],
  ['graphql', ['api', 'graphql', '-f', 'query={repository(owner:"example",name:"upstream"){id}}'], deny, deny],
  ['listed-contents', ['api', contents], allow, allow],
  ['listed-repository', ['api', 'repos/acme/web'], allow, allow],
  ['listed-write', ['api', 'repos/acme/web', '-X', 'PATCH', '-f', 'description=x'], ask, ask],
  ['issue-view', ['issue', 'view', '1', '-R', 'example/upstream'], deny, deny],
];

// Without the setting gh's own repository selection applies.
export const openRows = [
  ['label-color', ['label', 'edit', 'bug', '--color', '1d76db'], routine],
  ['label-rename', ['label', 'edit', 'bug', '--name', 'defect'], ask],
  ['label-delete', ['label', 'delete', 'bug'], destructive],
  ['transfer', ['issue', 'transfer', '461', 'example/upstream'], ask],
  ['help', ['label', 'edit', '--help'], allow],
  ['search', ['search', 'code', 'parse'], ask],
  ['api', ['api', upstream], ask],
];

const rows = (group, variables, entries) => ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  entries.map(([name, args, decisions]) => ({name: `maintenance-${group}-${name}-${profile}`, profile, argv: ['gh', ...args],
    ...(variables ? {variables} : {}), expected: decisions[index]})));
const repository = ['acme/web', 'acme/web-internal'];

export const githubRepositoryMaintenanceCases = {schema_version: 1, cases: [
  ...rows('scoped', {repository}, scopedRows),
  ...rows('unlisted', {repository}, unlistedRows.map(([name, args, off]) => [name, args, off])),
  ...rows('unlisted-reads', {repository, unlisted_reads: true}, unlistedRows.map(([name, args, , on]) => [name, args, on])),
  ...rows('open', undefined, openRows),
  ...rows('open-unlisted-reads', {unlisted_reads: true}, openRows),
]};
