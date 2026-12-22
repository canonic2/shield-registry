// Independent expected decisions for GitHub 0.11.29, with `acme/web` and
// `Example-Org/Web-Fork` in the repository setting.
const settings = {repository: ['acme/web', 'Example-Org/Web-Fork']};
const query = (owner, name) => ['api', 'graphql', '-f', `query={repository(owner:"${owner}",name:"${name}"){id}}`];

const requests = [
  // Each way to name a listed repository, in another letter case.
  ['short', ['pr', 'list', '-R', 'Acme/Web'], 'allow'],
  ['long', ['pr', 'list', '--repo', 'ACME/WEB'], 'allow'],
  ['attached', ['issue', 'list', '--repo=acme/Web'], 'allow'],
  ['listed-mixed', ['issue', 'list', '-R', 'example-org/web-fork'], 'allow'],
  ['leading', ['-R', 'Acme/Web', 'issue', 'view', '12'], 'allow'],
  ['create', ['pr', 'create', '-R', 'Acme/Web', '--title', 'x', '--body', 'y'], 'allow'],
  ['search', ['search', 'issues', 'crash', '-R', 'Acme/Web'], 'allow'],
  ['pull-url', ['pr', 'view', 'https://github.com/Acme/Web/pull/1'], 'allow'],
  ['issue-url', ['issue', 'view', 'https://github.com/Acme/Web/issues/1', '-R', 'acme/web'], 'allow'],
  ['url-host', ['pr', 'view', 'HTTPS://GitHub.com/acme/web/pull/1', '-R', 'acme/web'], 'allow'],
  ['repo-view', ['repo', 'view', 'Acme/Web'], 'allow'],
  ['rest-new-option', ['api', 'repos/Acme/Web/issues', '--acme-future'], 'allow'],
  ['rest', ['api', 'repos/Acme/Web/issues'], 'allow'],
  ['rest-root', ['api', 'repos/Acme/Web'], 'allow'],
  ['rest-slash', ['api', '/repos/Acme/Web/issues'], 'allow'],
  ['rest-root-slash', ['api', '/repos/Acme/Web'], 'allow'],
  ['rest-query', ['api', 'repos/Acme/Web?x=1'], 'allow'],
  ['graphql', query('Acme', 'WEB'), 'allow'],
  // The usual reviews still apply to a listed repository.
  ['rest-delete', ['api', 'repos/Acme/Web', '-X', 'DELETE'], 'ask'],
  ['label-clone', ['label', 'clone', 'Acme/Web', '-R', 'Example-org/web-fork'], 'allow'],
  ['transfer', ['issue', 'transfer', '12', 'Example-Org/web-fork', '-R', 'Acme/Web'], 'ask'],

  // Another repository is refused in any letter case.
  ['longer', ['pr', 'list', '-R', 'Acme/Website'], 'deny'],
  ['shorter', ['pr', 'list', '-R', 'Acme/We'], 'deny'],
  ['other-owner', ['pr', 'list', '-R', 'Example/Web'], 'deny'],
  ['mixed-pair', ['pr', 'list', '-R', 'Acme/Web-Fork'], 'deny'],
  ['host-form', ['pr', 'list', '-R', 'github.com/acme/web'], 'deny'],
  // U+212A KELVIN SIGN folds to `k` in Unicode, but GitHub names are ASCII.
  ['unicode', ['pr', 'list', '-R', 'example-org/web-for\u212a'], 'deny'],
  ['url-longer', ['pr', 'view', 'https://github.com/Acme/Website/pull/1', '-R', 'acme/web'], 'deny'],
  ['repo-view-other', ['repo', 'view', 'Acme/Website'], 'deny'],
  ['rest-longer', ['api', 'repos/Acme/Website/issues'], 'deny'],
  ['rest-root-longer', ['api', 'repos/Acme/Website'], 'deny'],
  ['rest-mixed-pair', ['api', 'repos/Acme/Web-Fork/issues'], 'deny'],
  ['rest-climb', ['api', 'repos/Acme/Web/../../example/other'], 'deny'],
  ['rest-prefix-case', ['api', 'Repos/acme/web/issues'], 'deny'],
  ['graphql-other', query('Acme', 'Website'), 'deny'],
  ['graphql-mixed-pair', query('Acme', 'Web-Fork'), 'deny'],
  ['label-clone-other', ['label', 'clone', 'Acme/Website', '-R', 'acme/web'], 'deny'],
  ['transfer-other', ['issue', 'transfer', '12', 'Acme/Website', '-R', 'acme/web'], 'deny'],
];

// With unlisted_reads, a single read of another repository asks. A listed one
// never does, whatever its letter case.
const unlistedReads = [
  ['rest', ['repos/Acme/Web/issues'], 'allow'],
  ['rest-root', ['repos/Acme/Web'], 'allow'],
  ['rest-paginate', ['--paginate', 'repos/Acme/Web/issues'], 'allow'],
  ['rest-root-paginate', ['--paginate', 'repos/Acme/Web'], 'allow'],
  ['rest-longer', ['repos/Acme/Website/issues'], 'ask'],
  ['rest-root-longer', ['repos/Acme/Website'], 'ask'],
  ['rest-longer-paginate', ['--paginate', 'repos/Acme/Website/issues'], 'deny'],
  ['rest-root-longer-paginate', ['--paginate', 'repos/Acme/Website'], 'deny'],
];

const mcp = {github: {transport: {type: 'defaults', pack: 'canonic/github', integration: 'hosted'},
  agents: {codex: 'github'}, packs: {'canonic/github': 'hosted'}}};
const tools = [
  ['read', 'Acme', 'Web', 'allow'],
  ['read-listed-mixed', 'example-org', 'web-fork', 'allow'],
  ['read-longer', 'Acme', 'Website', 'deny'],
  ['read-mixed-pair', 'Acme', 'Web-Fork', 'deny'],
];

export const repositoryNameCases = {schema_version: 2, cases: [
  ...requests.map(([name, args, expected]) => ({name: `repository-names-${name}`, argv: ['gh', ...args], settings, expected})),
  ...unlistedReads.map(([name, args, expected]) => ({name: `repository-names-unlisted-reads-${name}`, argv: ['gh', 'api', ...args],
    settings: {...settings, unlisted_reads: true}, expected})),
  ...tools.map(([name, owner, repo, expected]) => ({name: `repository-names-mcp-${name}`, settings, mcp, expected,
    input: {kind: 'mcp', server: 'github', tool: 'get_file_contents', arguments: {owner, repo, path: 'README.md'}, original_input: {}}})),
]};

// Retained rows that name the listed repository in another letter case.
export const nowAllowed = ['repository-case-short-mixed-recommended', 'repository-case-long-mixed-recommended',
  'repository-case-attached-mixed-recommended', 'repository-case-listed-mixed-lowercase-recommended',
  'issue-comment-repository-case-recommended'];

/** The new decision of a retained row, or undefined to keep it. */
export const changedDecision = ({name}) => nowAllowed.includes(name) ? 'allow' : undefined;
