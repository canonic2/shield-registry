// Independent expected decisions for the opt-in reads of GitHub 0.11.29, with
// `acme/web` as the project's repository.
const repository = ['acme/web'];
const settings = {
  off: {repository},
  list: {repository, read_repositories: ['example-org', 'Example/Tools']},
  'list-reviewed': {repository, read_repositories: ['example-org', 'Example/Tools'], unlisted_reads: true},
  all: {repository, read_all_repositories: true},
  'all-reviewed': {repository, read_all_repositories: true, unlisted_reads: true},
  'all-and-list': {repository, read_repositories: ['example-org'], read_all_repositories: true},
};
const query = text => ['graphql', '-f', `query=${text}`];
const root = (owner, name) => `repository(owner:"${owner}",name:"${name}"){id}`;

// Each row: name, arguments after `gh api`, then the decision with the settings
// off, with the list, with the list and unlisted_reads, and with every read
// open. unlisted_reads and the list change nothing once every read is open.
const requests = [
  // Plain reads of a listed owner's repositories.
  ['owner-path', ['repos/example-org/api/contents/README.md'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-path-case', ['repos/Example-Org/API/issues'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-root', ['repos/example-org/api'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-root-query', ['repos/example-org/api?x=1'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-slash', ['/repos/example-org/api/issues'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-root-slash', ['/repos/example-org/api'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-path-query', ['repos/example-org/api/issues?state=all&per_page=100'], 'deny', 'allow', 'allow', 'allow'],
  ['owner-options', ['-X', 'GET', '--paginate', '-H', 'Accept: application/vnd.github+json', 'repos/example-org/api/issues', '--jq', '.[].title'],
    'deny', 'allow', 'allow', 'allow'],
  // Plain reads of a listed repository.
  ['repository-path', ['repos/example/tools/issues'], 'deny', 'allow', 'allow', 'allow'],
  ['repository-root', ['repos/example/tools'], 'deny', 'allow', 'allow', 'allow'],
  ['repository-root-paginate', ['--paginate', 'repos/example/tools'], 'deny', 'allow', 'allow', 'allow'],
  ['repository-root-query', ['repos/example/tools?x=1'], 'deny', 'allow', 'allow', 'allow'],
  ['repository-slash', ['/repos/example/tools/issues'], 'deny', 'allow', 'allow', 'allow'],
  ['repository-root-slash', ['/repos/example/tools'], 'deny', 'allow', 'allow', 'allow'],
  // The project's own repository keeps its decisions.
  ['own-path', ['repos/acme/web/issues'], 'allow', 'allow', 'allow', 'allow'],
  ['own-root', ['repos/acme/web'], 'allow', 'allow', 'allow', 'allow'],
  ['own-new-option', ['repos/acme/web/issues', '--acme-future'], 'allow', 'allow', 'allow', 'allow'],
  ['own-write', ['repos/acme/web/issues', '-f', 'title=x'], 'ask', 'ask', 'ask', 'ask'],

  // Names that only start like an entry.
  ['owner-longer', ['repos/example-orgs/api/issues'], 'deny', 'deny', 'ask', 'allow'],
  ['owner-longer-root', ['repos/example-orgs/api'], 'deny', 'deny', 'ask', 'allow'],
  ['repository-longer', ['repos/example/tools-extra/issues'], 'deny', 'deny', 'ask', 'allow'],
  ['repository-longer-root', ['repos/example/tools-extra'], 'deny', 'deny', 'ask', 'allow'],
  ['repository-longer-root-query', ['repos/example/tools-extra?x=1'], 'deny', 'deny', 'deny', 'allow'],
  ['repository-longer-slash', ['/repos/example/tools-extra/issues'], 'deny', 'deny', 'deny', 'allow'],
  ['repository-longer-root-slash', ['/repos/example/tools-extra'], 'deny', 'deny', 'deny', 'allow'],
  ['repository-owner', ['repos/example/other/issues'], 'deny', 'deny', 'ask', 'allow'],
  // unlisted_reads asks only about well-formed names, and refuses the rest.
  ['unusual-owner', ['repos/acme_org/api/issues'], 'deny', 'deny', 'deny', 'allow'],
  ['unusual-owner-root', ['repos/acme_org/api'], 'deny', 'deny', 'deny', 'allow'],
  ['unlisted-paginate', ['--paginate', 'repos/example/other/issues'], 'deny', 'deny', 'ask', 'allow'],
  ['unlisted-root-paginate', ['--paginate', 'repos/example/other'], 'deny', 'deny', 'ask', 'allow'],

  // Writes and requests that are more than a plain read.
  ['fields', ['repos/example-org/api/issues', '-f', 'title=x'], 'deny', 'deny', 'deny', 'deny'],
  ['typed-fields', ['repos/example-org/api/issues', '-F', 'title=@notes.txt'], 'deny', 'deny', 'deny', 'deny'],
  ['get-fields', ['-X', 'GET', 'repos/example-org/api/issues', '-f', 'state=all'], 'deny', 'deny', 'deny', 'deny'],
  ['input', ['repos/example-org/api/issues', '--input', 'body.json'], 'deny', 'deny', 'deny', 'deny'],
  ['post', ['-X', 'POST', 'repos/example-org/api/issues'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-root', ['-X', 'DELETE', 'repos/example-org/api'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-attached', ['-XDELETE', 'repos/example/tools'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-last', ['repos/example/tools', '--method=DELETE'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-query', ['-X', 'DELETE', 'repos/example/tools?x=1'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-slash', ['-X', 'DELETE', '/repos/example-org/api/issues/1'], 'deny', 'deny', 'deny', 'deny'],
  ['delete-root-slash', ['-X', 'DELETE', '/repos/example/tools'], 'deny', 'deny', 'deny', 'deny'],
  ['method-override', ['repos/example-org/api', '-H', 'X-HTTP-Method-Override: DELETE'], 'deny', 'deny', 'deny', 'deny'],
  ['new-option', ['repos/example-org/api', '--acme-future'], 'deny', 'deny', 'deny', 'deny'],
  ['jq-env', ['repos/example-org/api', '--jq', 'env'], 'deny', 'deny', 'deny', 'deny'],
  ['other-host', ['--hostname', 'github.example.com', 'repos/example-org/api/issues'], 'deny', 'deny', 'deny', 'deny'],
  ['climb', ['repos/example-org/../acme/web'], 'deny', 'deny', 'deny', 'deny'],
  ['climb-encoded', ['repos/example-org/%2e%2e/other/x'], 'deny', 'deny', 'deny', 'deny'],
  ['full-url', ['https://api.github.com/repos/example-org/api'], 'deny', 'deny', 'deny', 'deny'],
  ['placeholder', ['repos/{owner}/{repo}/issues'], 'deny', 'deny', 'deny', 'deny'],
  ['two-endpoints', ['repos/example-org/api', 'repos/example/other'], 'deny', 'deny', 'deny', 'deny'],

  // Reads that name no single repository.
  ['search', ['search/issues?q=crash'], 'ask', 'ask', 'ask', 'allow'],
  ['account', ['user/repos'], 'ask', 'ask', 'ask', 'allow'],
  ['account-write', ['user/repos', '-f', 'name=x'], 'ask', 'ask', 'ask', 'ask'],

  // GraphQL. A repository entry has no separate owner and name to compare.
  ['graphql-own', query(`{${root('acme', 'web')}}`), 'allow', 'allow', 'allow', 'allow'],
  ['graphql-owner', query(`{${root('Example-Org', 'api')}}`), 'deny', 'allow', 'allow', 'allow'],
  ['graphql-repository', query(`{${root('example', 'tools')}}`), 'deny', 'deny', 'deny', 'allow'],
  ['graphql-owner-longer', query(`{${root('example-orgs', 'api')}}`), 'deny', 'deny', 'deny', 'allow'],
  ['graphql-mixed', query(`{a:${root('example-org', 'api')} b:${root('example', 'other')}}`), 'deny', 'deny', 'deny', 'allow'],
  ['graphql-other-root', query('{viewer{login}}'), 'ask', 'ask', 'ask', 'allow'],
  ['graphql-mutation', query('mutation{addStar(input:{starrableId:"R_1"}){clientMutationId}}'), 'ask', 'ask', 'ask', 'ask'],
];
const columns = {off: 0, list: 1, 'list-reviewed': 2, all: 3, 'all-reviewed': 3, 'all-and-list': 3};

// Other gh commands stay limited to the repository setting.
const commands = [
  ['issue-list', ['issue', 'list', '-R', 'example-org/api']],
  ['repo-view', ['repo', 'view', 'example/tools']],
  ['issue-create', ['issue', 'create', '-R', 'example-org/api', '--title', 'x', '--body', 'y']],
];

export const unlistedReadCases = {schema_version: 2, cases: Object.entries(settings).flatMap(([mode, values]) => [
  ...requests.map(([name, args, ...expected]) => ({name: `unlisted-read-${mode}-${name}`, argv: ['gh', 'api', ...args],
    settings: values, expected: expected[columns[mode]]})),
  ...commands.map(([name, args]) => ({name: `unlisted-read-${mode}-command-${name}`, argv: ['gh', ...args], settings: values, expected: 'deny'})),
])};
