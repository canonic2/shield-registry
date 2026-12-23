// Independent expected decisions for the `pull_request_merges`,
// `pull_request_reviews` and `releases` settings of GitHub 0.11.30, with and
// without a repository setting.
const web = ['-R', 'acme/web'];
const reviews = 'repos/acme/web/pulls/12/reviews';

// Each row: name, arguments after `gh`, then the decision when the setting
// allows and when it asks.
const requests = {
  pull_request_merges: [
    ['merge', ['pr', 'merge', '12', ...web, '--squash'], 'allow', 'ask'],
    ['merge-head', ['pr', 'merge', '120', ...web, '--squash', '--match-head-commit', '8ae9bd6bcf6e6937f0b79e335da4504e7a607104'], 'allow', 'ask'],
    ['merge-short', ['pr', 'merge', '12', ...web, '-s', '-d'], 'allow', 'ask'],
    ['merge-leading', [...web, 'pr', 'merge', '12', '--rebase'], 'allow', 'ask'],
    ['merge-branch', ['pr', 'merge', 'fix', ...web, '--merge'], 'allow', 'ask'],
    ['merge-auto', ['pr', 'merge', '12', ...web, '--auto', '--squash'], 'allow', 'ask'],
    ['merge-delete-branch', ['pr', 'merge', '12', ...web, '--squash', '--delete-branch'], 'allow', 'ask'],
    ['merge-body-file', ['pr', 'merge', '12', ...web, '--squash', '--body-file', 'notes.md'], 'allow', 'ask'],
    ['merge-body-file-outside', ['pr', 'merge', '12', ...web, '--squash', '--body-file', '/etc/hosts'], 'ask', 'ask'],
    ['merge-admin', ['pr', 'merge', '12', ...web, '--squash', '--admin'], 'ask', 'ask'],
    ['merge-admin-value', ['pr', 'merge', '12', ...web, '--squash', '--admin=true'], 'ask', 'ask'],
    ['merge-admin-leading', [...web, 'pr', 'merge', '--admin', '12'], 'ask', 'ask'],
    ['merge-api', ['api', '-X', 'PUT', 'repos/acme/web/pulls/12/merge'], 'ask', 'ask'],
    ['close-delete-branch', ['pr', 'close', '12', ...web, '--delete-branch'], 'ask', 'ask'],
  ],
  pull_request_reviews: [
    ['approve', ['pr', 'review', '12', ...web, '--approve'], 'allow', 'ask'],
    ['approve-leading', [...web, 'pr', 'review', '12', '-a'], 'allow', 'ask'],
    ['request-changes', ['pr', 'review', '12', ...web, '--request-changes', '--body', 'See inline'], 'allow', 'ask'],
    ['comment', ['pr', 'review', '12', ...web, '-c', '-b', 'Looks good'], 'allow', 'ask'],
    ['body-file', ['pr', 'review', '12', ...web, '--comment', '-F', 'review.md'], 'allow', 'ask'],
    ['body-file-outside', ['pr', 'review', '12', ...web, '--comment', '-F', '/etc/hosts'], 'ask', 'ask'],
    ['body-file-attached', ['pr', 'review', '12', ...web, '--comment', '--body-file=/etc/hosts'], 'ask', 'ask'],
    ['body-file-env', ['pr', 'review', '12', ...web, '--comment', '-F', '.env'], 'ask', 'ask'],
    ['api', ['api', reviews, '-f', 'event=APPROVE'], 'allow', 'ask'],
    ['api-field', ['api', reviews, '--method', 'POST', '-F', 'event=COMMENT', '-f', 'body=Thanks'], 'allow', 'ask'],
    ['api-input', ['api', reviews, '--method', 'POST', '--input', 'review.json'], 'allow', 'ask'],
    ['api-input-outside', ['api', reviews, '--method', 'POST', '--input', '/etc/hosts'], 'ask', 'ask'],
    ['api-file-field', ['api', reviews, '-f', 'event=COMMENT', '-F', 'body=@review.md'], 'ask', 'ask'],
    ['api-header', ['api', reviews, '-f', 'event=COMMENT', '-H', 'X-Acme: 1'], 'ask', 'ask'],
    ['api-delete', ['api', `${reviews}/1`, '--method', 'DELETE'], 'ask', 'ask'],
    ['api-dismiss', ['api', `${reviews}/1/dismissals`, '--method', 'PUT', '-f', 'message=Old'], 'ask', 'ask'],
  ],
  releases: [
    ['create', ['release', 'create', 'v1.0.0', ...web], 'allow', 'ask'],
    ['create-leading', [...web, 'release', 'create', 'v1.0.0', '--draft'], 'allow', 'ask'],
    ['create-alias', ['release', 'new', 'v1.0.0', ...web], 'allow', 'ask'],
    ['create-notes', ['release', 'create', 'v1.0.0', ...web, '--title', 'One', '--notes', 'First /etc release'], 'allow', 'ask'],
    ['create-assets', ['release', 'create', 'v1.0.0', ...web, 'dist/app.zip', 'dist/app.tgz#Source code'], 'allow', 'ask'],
    ['create-assets-nested', ['release', 'create', 'v1.0.0', ...web, 'dist/linux/amd64/app.zip', './dist/mac/app.dmg'], 'allow', 'ask'],
    ['create-latest', ['release', 'create', 'v1.0.0', ...web, '--latest=false', '--prerelease', 'dist/app.zip'], 'allow', 'ask'],
    ['create-latest-outside', ['release', 'create', 'v1.0.0', ...web, '--latest', '/etc/hosts'], 'ask', 'ask'],
    ['create-notes-file', ['release', 'create', 'v1.0.0', ...web, '--notes-file', 'CHANGELOG.md'], 'allow', 'ask'],
    ['create-notes-file-outside', ['release', 'create', 'v1.0.0', ...web, '-F', '/etc/hosts'], 'ask', 'ask'],
    ['create-asset-outside', ['release', 'create', 'v1.0.0', ...web, '/etc/hosts'], 'ask', 'ask'],
    ['alias-asset-outside', ['release', 'new', 'v1.0.0', ...web, '/etc/hosts'], 'ask', 'ask'],
    ['edit', ['release', 'edit', 'v1.0.0', ...web, '--draft=false'], 'allow', 'ask'],
    ['upload', ['release', 'upload', 'v1.0.0', ...web, 'dist/app.zip'], 'allow', 'ask'],
    ['upload-outside', ['release', 'upload', 'v1.0.0', ...web, 'dist/app.zip', '../secret.zip'], 'ask', 'ask'],
    ['upload-label-outside', ['release', 'upload', 'v1.0.0', ...web, '/etc/hosts#Hosts'], 'ask', 'ask'],
    ['upload-label-path', ['release', 'upload', 'v1.0.0', ...web, 'app.zip#a/b'], 'allow', 'ask'],
    ['upload-label-escape', ['release', 'upload', 'v1.0.0', ...web, '../../secret#/../../../acme/web/app.zip'], 'ask', 'ask'],
    ['upload-label-escape-inside', ['release', 'upload', 'v1.0.0', ...web, '../tmp/secret#/../../dist/app.zip'], 'ask', 'ask'],
    ['upload-label-env', ['release', 'upload', 'v1.0.0', ...web, '.env#Settings'], 'ask', 'ask'],
    ['upload-env', ['release', 'upload', 'v1.0.0', ...web, '.env'], 'ask', 'ask'],
    ['upload-glob', ['release', 'upload', 'v1.0.0', ...web, 'dist/*'], 'ask', 'ask'],
    ['upload-clobber', ['release', 'upload', 'v1.0.0', ...web, 'dist/app.zip', '--clobber'], 'ask', 'ask'],
    ['delete', ['release', 'delete', 'v1.0.0', ...web], 'ask', 'ask'],
    ['delete-asset', ['release', 'delete-asset', 'v1.0.0', 'app.zip', ...web], 'ask', 'ask'],
    ['view', ['release', 'view', 'v1.0.0', ...web], 'allow', 'allow'],
  ],
};

// With the repository setting, another repository is refused with either value.
const outside = {
  pull_request_merges: [['merge-other', ['pr', 'merge', '12', '-R', 'example/other']], ['merge-checkout', ['pr', 'merge', '--squash']]],
  pull_request_reviews: [['review-other', ['pr', 'review', '12', '-R', 'example/other', '--approve']],
    ['api-other', ['api', 'repos/example/other/pulls/12/reviews', '-f', 'event=APPROVE']]],
  releases: [['create-other', ['release', 'create', 'v1.0.0', '-R', 'example/other']], ['create-checkout', ['release', 'create', 'v1.0.0']]],
};

const mcp = {github: {transport: {type: 'defaults', pack: 'canonic/github', integration: 'hosted'},
  agents: {codex: 'github'}, packs: {'canonic/github': 'hosted'}}};
// Each row: name, tool, repository, then the same two decisions. Another
// repository is refused only with the repository setting.
const tools = [
  ['mcp-merge', 'merge_pull_request', 'web', 'allow', 'ask'],
  ['mcp-merge-other', 'merge_pull_request', 'other', 'allow', 'ask'],
  ['mcp-push', 'push_files', 'web', 'ask', 'ask'],
];

const values = [['unset', undefined, 2], ['allow', 'allow', 2], ['ask', 'ask', 3]];
const scopes = [['open', {}], ['scoped', {repository: ['acme/web']}]];
const withSettings = settings => Object.keys(settings).length ? {settings} : {};

export const actionSettingCases = {schema_version: 2, cases: Object.keys(requests).flatMap(setting =>
  values.flatMap(([value, chosen, column]) => scopes.flatMap(([scope, limits]) => {
    const name = row => `${setting.replaceAll('_', '-')}-${value}-${scope}-${row}`;
    const settings = withSettings({...limits, ...chosen ? {[setting]: chosen} : {}});
    return [
      ...requests[setting].map(row => ({name: name(row[0]), argv: ['gh', ...row[1]], ...settings, expected: row[column]})),
      ...scope === 'scoped' ? outside[setting].map(([row, args]) => ({name: name(row), argv: ['gh', ...args], ...settings, expected: 'deny'})) : [],
      ...setting === 'pull_request_merges' ? tools.map(row => ({name: name(row[0]), ...settings, mcp,
        expected: scope === 'scoped' && row[2] !== 'web' ? 'deny' : row[column + 1],
        input: {kind: 'mcp', server: 'github', tool: row[1], arguments: {owner: 'acme', repo: row[2]}, original_input: {}}})) : [],
    ];
  })))};

// The two scopes of a retained family, such as `unscoped-merge-recommended`.
const both = names => ['unscoped', 'scoped'].flatMap(scope => names.map(name => `${scope}-${name}-recommended`));

/** Retained rows that merge, review, publish or download, and no longer ask. */
export const actionsNowAllowed = [
  ...both(['merge', 'merge-leading', 'merge-interleaved', 'merge-auto', 'merge-branch', 'merge-future', 'merge-delete',
    'merge-delete-short', 'pr-merge-branch', 'mcp-hosted-merge', 'mcp-local-merge', 'mcp-local-read-only-merge',
    'review-post-options-first', 'review-post-short-cluster', 'review-explicit-host', 'rest-explicit-host-post']),
  // Without the repository setting, any repository, or the checkout's.
  ...['merge-current', 'outside-merge', 'repeated-target', 'mcp-hosted-outside-merge', 'mcp-local-outside-merge',
    'mcp-local-read-only-outside-merge', 'review-other-repository', 'review-sibling-repository'].map(name => `unscoped-${name}-recommended`),
  ...['input', 'method-first', 'implicit-post', 'hostname'].map(name => `rest-write-review-${name}-recommended`),
  'rest-write-unscoped-review-recommended', 'scoped-two-rest-fork-post-recommended', 'maintenance-scoped-merge-recommended',
  ...['scoped', 'open'].flatMap(scope => ['release-create', 'release-create-leading', 'pr-review', 'pr-merge-option']
    .map(name => `default-${scope}-${name}-recommended`)),
  'download-all-explicit-recommended', 'download-all-options-first-recommended', 'run-download-no-name-recommended',
];
