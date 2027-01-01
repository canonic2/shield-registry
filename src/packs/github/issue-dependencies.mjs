// GitHub 0.11.35 addition for issue #211: allow `gh api` writes that link or
// unlink `blocked_by` issue dependencies on a repository while keeping unlisted
// repositories denied (via `cli-api-*` scope gates) and arbitrary endpoints,
// custom headers, `--input`, `=@` file uploads, other hosts and unsafe
// `--jq`/`--template` expressions at Ask.
import {findEntry} from '../shared/action-settings.mjs';
import {shell} from '../shared/allow-by-default.mjs';

export const issueDependencyRules = ['api-issue-dependency-add', 'api-issue-dependency-remove'];

const repoSegment = '/?repos/[A-Za-z0-9][A-Za-z0-9-]*/\\.*[A-Za-z0-9_-][A-Za-z0-9_.-]*';
export const blockedByEndpoint = `${repoSegment}/issues/[1-9][0-9]*/dependencies/blocked_by`;
export const blockedByItemEndpoint = `${blockedByEndpoint}/[1-9][0-9]*`;

const flags = ['--allow-escape-sequences', '-i', '--include', '--silent', '--verbose'];
const expressionNames = new Set(['-q', '--jq', '-t', '--template']);
const issueIdField = {regex: 'issue_id=[1-9][0-9]*'};

export function addIssueDependencies(pack) {
  const review = findEntry(pack.rules, 'api-pull-review');
  const {executable} = review.conditions;
  const expressions = review.conditions.arguments.values.filter(option => expressionNames.has(option.name));
  if (expressions.length !== 4) {
    throw new Error(`Expected 4 expression options on api-pull-review, found ${expressions.length}`);
  }
  const apiRule = ({id, method, extraValues = [], endpoint, requireAny, reason}) => ({
    id,
    conditions: {
      domain: 'argv',
      executable: structuredClone(executable),
      arguments: {
        kind: 'options',
        prefix: ['api'],
        flags: [...flags],
        values: [
          {name: '-X', match: method},
          {name: '--method', match: method},
          ...extraValues,
          ...structuredClone(expressions),
          {name: '--hostname', match: 'github.com'},
        ],
        operands: {match: {regex: endpoint}, min: 1, max: 1},
        require_any: requireAny,
      },
    },
    decision: 'allow',
    reason,
  });

  pack.rules.push(
    apiRule({
      id: 'api-issue-dependency-add',
      method: 'POST',
      extraValues: ['-F', '--field', '-f', '--raw-field'].map(name => ({name, match: structuredClone(issueIdField)})),
      endpoint: blockedByEndpoint,
      requireAny: ['-F', '--field', '-f', '--raw-field'],
      reason: 'Add a blocked_by issue dependency in a repository.',
    }),
    apiRule({
      id: 'api-issue-dependency-remove',
      method: 'DELETE',
      endpoint: blockedByItemEndpoint,
      requireAny: ['-X', '--method'],
      reason: 'Remove a blocked_by issue dependency in a repository.',
    }),
  );
}

const scoped = {repository: ['acme/app']};
const endpoint = 'repos/acme/app/issues/42/dependencies/blocked_by';
const otherEndpoint = 'repos/other/app/issues/42/dependencies/blocked_by';

const rows = [
  // Allowed POST forms
  ['post-method-jq', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '--jq', '.html_url'], 'allow', scoped],
  ['post-short-method-long-field', ['-X', 'POST', endpoint, '--field', 'issue_id=12345'], 'allow', scoped],
  ['post-implicit', [endpoint, '-F', 'issue_id=12345'], 'allow', scoped],
  ['post-equals', ['--method=POST', '--field=issue_id=12345', endpoint], 'allow', scoped],
  ['post-short-attached', ['-XPOST', '-Fissue_id=12345', endpoint], 'allow', scoped],
  ['post-leading-slash', [`/${endpoint}`, '-F', 'issue_id=12345'], 'allow', scoped],
  ['post-case-insensitive', ['repos/Acme/App/issues/42/dependencies/blocked_by', '-F', 'issue_id=12345'], 'allow', scoped],
  ['post-hostname-flags', ['--hostname', 'github.com', '--method', 'POST', endpoint, '-F', 'issue_id=12345', '--silent', '--allow-escape-sequences'], 'allow', scoped],
  ['post-raw-field', [endpoint, '-f', 'issue_id=12345'], 'allow', scoped],
  ['post-jq-string-env', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '--jq', '.title | test("env")'], 'allow', scoped],
  ['post-template-safe', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '-t', '{{.id}}'], 'allow', scoped],
  ['post-unscoped', ['--method', 'POST', endpoint, '-F', 'issue_id=12345'], 'allow', {}],
  // Allowed DELETE forms
  ['delete-method', ['--method', 'DELETE', `${endpoint}/12345`], 'allow', scoped],
  ['delete-short-jq', ['-X', 'DELETE', `${endpoint}/12345`, '--jq', '.id'], 'allow', scoped],
  ['delete-leading-slash', ['-X', 'DELETE', `/${endpoint}/12345`], 'allow', scoped],
  ['delete-case-insensitive', ['--method=DELETE', 'repos/Acme/App/issues/42/dependencies/blocked_by/12345', '--silent'], 'allow', scoped],
  ['delete-hostname', ['--hostname', 'github.com', '-X', 'DELETE', `${endpoint}/12345`], 'allow', scoped],
  ['delete-unscoped', ['--method', 'DELETE', `${endpoint}/12345`], 'allow', {}],
  // Denied repository scope / indirect path boundaries
  ['post-unlisted-repo', ['--method', 'POST', otherEndpoint, '-F', 'issue_id=12345'], 'deny', scoped],
  ['post-unlisted-slash', ['--method', 'POST', `/${otherEndpoint}`, '-F', 'issue_id=12345'], 'deny', scoped],
  ['post-unlisted-with-read-list', ['--method', 'POST', otherEndpoint, '-F', 'issue_id=12345'], 'deny', {...scoped, read_repositories: ['other/app']}],
  ['post-unlisted-with-read-all', ['--method', 'POST', otherEndpoint, '-F', 'issue_id=12345'], 'deny', {...scoped, read_all_repositories: true}],
  ['post-traversal', ['--method', 'POST', 'repos/acme/app/issues/42/../../other/app/issues/1/dependencies/blocked_by', '-F', 'issue_id=12345'], 'deny', scoped],
  ['post-placeholder', ['--method', 'POST', 'repos/{owner}/{repo}/issues/42/dependencies/blocked_by', '-F', 'issue_id=12345'], 'deny', scoped],
  ['delete-unlisted-repo', ['--method', 'DELETE', `${otherEndpoint}/12345`], 'deny', scoped],
  ['delete-unlisted-slash', ['--method', 'DELETE', `/${otherEndpoint}/12345`], 'deny', scoped],
  ['delete-unlisted-with-read-all', ['--method', 'DELETE', `${otherEndpoint}/12345`], 'deny', {...scoped, read_all_repositories: true}],
  // Ask boundaries for POST
  ['post-file-upload', ['--method', 'POST', endpoint, '-F', 'issue_id=@secret.txt'], 'ask', scoped],
  ['post-extra-file-upload', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '-F', 'other=@secret.txt'], 'ask', scoped],
  ['post-input-outside', ['--method', 'POST', endpoint, '--input', '/etc/hosts'], 'ask', scoped],
  ['post-input-local', ['--method', 'POST', endpoint, '--input', 'dep.json'], 'ask', scoped],
  ['post-missing-field', ['--method', 'POST', endpoint], 'ask', scoped],
  ['post-zero-id', ['--method', 'POST', endpoint, '-F', 'issue_id=0'], 'ask', scoped],
  ['post-non-numeric-id', ['--method', 'POST', endpoint, '-F', 'issue_id=abc'], 'ask', scoped],
  ['post-other-field', ['--method', 'POST', endpoint, '-F', 'title=hello'], 'ask', scoped],
  ['post-custom-header', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '-H', 'X-Custom: 1'], 'ask', scoped],
  ['post-other-host', [endpoint, '--method', 'POST', '-F', 'issue_id=12345', '--hostname', 'ghe.example.com'], 'ask', scoped],
  ['post-other-host-unscoped', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '--hostname', 'ghe.example.com'], 'ask', {}],
  ['post-jq-env', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '--jq', 'env'], 'ask', scoped],
  ['post-template-env', ['--method', 'POST', endpoint, '-F', 'issue_id=12345', '--template', '{{$ENV}}'], 'ask', scoped],
  ['post-put-method', ['--method', 'PUT', endpoint, '-F', 'issue_id=12345'], 'ask', scoped],
  ['post-other-endpoint', ['--method', 'POST', 'repos/acme/app/issues/42/comments', '-F', 'issue_id=12345'], 'ask', scoped],
  ['post-zero-issue', ['--method', 'POST', 'repos/acme/app/issues/0/dependencies/blocked_by', '-F', 'issue_id=12345'], 'ask', scoped],
  // Ask boundaries for DELETE
  ['delete-missing-id', ['--method', 'DELETE', endpoint], 'ask', scoped],
  ['delete-zero-id', ['--method', 'DELETE', `${endpoint}/0`], 'ask', scoped],
  ['delete-non-numeric-id', ['--method', 'DELETE', `${endpoint}/abc`], 'ask', scoped],
  ['delete-custom-header', ['--method', 'DELETE', `${endpoint}/12345`, '-H', 'X-Custom: 1'], 'ask', scoped],
  ['delete-field-upload', ['--method', 'DELETE', `${endpoint}/12345`, '-F', 'issue_id=@secret.txt'], 'ask', scoped],
  ['delete-jq-env', ['--method', 'DELETE', `${endpoint}/12345`, '--jq', '$ENV.GH_TOKEN'], 'ask', scoped],
  ['delete-other-host', [`${endpoint}/12345`, '--method', 'DELETE', '--hostname', 'ghe.example.com'], 'ask', scoped],
  ['delete-other-endpoint', ['--method', 'DELETE', 'repos/acme/app/issues/42/comments/12345'], 'ask', scoped],
];

const quote = word => (/[\s"'\\|()[\]{}?*$]/.test(word) ? `'${word}'` : word);
export const issueDependencyCases = rows.flatMap(([name, args, expected, settings]) => {
  const argv = ['gh', 'api', ...args];
  const source = argv.map(quote).join(' ');
  const extra = Object.keys(settings).length ? {settings} : {};
  return [
    {name: `issue-dependency-${name}`, argv, ...extra, expected},
    {name: `issue-dependency-${name}-shell`, ...shell(source), ...extra, expected},
  ];
});
