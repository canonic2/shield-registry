// Independent expected decisions for GitHub 0.11.18 (issue #59). An output
// expression on a scoped read is routine whatever its text; selectors that name
// another repository and expressions that read the environment keep their
// refusal or review.
const routine = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const repo = ['-R', 'acme/widgets'];
const fields = ['--json', 'title,body,labels,state,updatedAt'];
const sliced = '"\\(.title)\\n\\([.labels[].name])\\n\\(.updatedAt)\\n\\(.body[0:1500])"';

export const viewExpressionRows = [
  ['slice-in-interpolation', ['issue', 'view', '22', ...repo, ...fields, '--jq', sliced], routine],
  ['plain-interpolation', ['issue', 'view', '22', ...repo, ...fields, '--jq', '"\\(.title)\\n\\(.body)"'], routine],
  ['slice-outside-interpolation', ['issue', 'view', '22', ...repo, ...fields, '--jq', '.title + "\\n" + .body[0:1500]'], routine],
  ['short-option', ['issue', 'view', '22', ...repo, ...fields, '-q', sliced], routine],
  ['attached-value', ['issue', 'view', '22', ...repo, ...fields, `--jq=${sliced}`], routine],
  ['object-slice', ['issue', 'view', '22', ...repo, ...fields, '--jq', '{title,head:.body[:200]}'], routine],
  ['selector-like-text', ['issue', 'view', '22', ...repo, ...fields, '--jq', 'acme/other#3'], routine],
  ['template', ['issue', 'view', '22', ...repo, ...fields, '--template', '{{.title}}:{{.state}}'], routine],
  ['pr-view', ['pr', 'view', '7', ...repo, '--json', 'title,body', '--jq', '"\\(.title):\\(.body[0:80])"'], routine],
  // Selectors and environment access keep their decisions.
  ['unlisted-repository', ['issue', 'view', '22', '-R', 'acme/other', ...fields, '--jq', sliced], deny],
  ['missing-repository', ['issue', 'view', '22', ...fields, '--jq', sliced], deny],
  ['owner-branch-operand', ['pr', 'view', 'other:feature', ...repo, '--json', 'title', '--jq', '.title'], deny],
  ['issue-reference-operand', ['issue', 'view', 'acme/other#3', ...repo, ...fields, '--jq', sliced], deny],
  ['url-operand', ['issue', 'view', 'https://github.com/acme/other/issues/3', ...repo, ...fields, '--jq', sliced], deny],
  ['environment', ['issue', 'view', '22', ...repo, ...fields, '--jq', '"\\(env.GH_TOKEN[0:4])"'], review],
  // A leading -R names a listed repository. `issue-pr-view` covers that spelling
  // with --json but lists no expression option, and `read-options`, which covers
  // expressions, accepts no leading option: with an expression the unmatched Ask
  // decides.
  ['leading-repository', ['-R', 'acme/widgets', 'issue', 'view', '22', ...fields], ['allow', 'allow', 'allow']],
  ['leading-repository-slice', ['-R', 'acme/widgets', 'issue', 'view', '22', ...fields, '--jq', sliced], review],
];

export const githubViewExpressionCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => viewExpressionRows.map(([name, args, decisions]) => ({
    name: `view-expression-${name}-${profile}`, profile, argv: ['gh', ...args],
    variables: {repository: ['acme/widgets']}, expected: decisions[index],
  }))),
};
