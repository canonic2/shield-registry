// Independent expected decisions for GitHub 0.11.16 (issue #54). Submitting a
// review and deleting a branch are public or destructive writes, so they keep
// their Ask; reads and scope refusals keep their earlier decisions.
const ask = ['ask', 'ask', 'ask'];
const allow = ['allow', 'allow', 'allow'];
const deny = ['deny', 'deny', 'deny'];
const reviews = 'repos/acme/widgets/pulls/12/reviews';
const branch = 'repos/acme/widgets/git/refs/heads/feature-x';

// [name, gh arguments, decisions, the rule whose reason the approval shows]
export const restWriteRows = [
  ['review-input', ['api', reviews, '--method', 'POST', '--input', 'review.json', '--jq', '{html_url, state}'], ask, 'repository-pull-review-submit'],
  ['review-method-first', ['api', '-X', 'POST', reviews, '-f', 'event=COMMENT', '-f', 'body=Looks good'], ask, 'repository-pull-review-submit'],
  ['review-implicit-post', ['api', reviews, '-F', 'event=REQUEST_CHANGES', '-f', 'body=See inline'], ask, 'repository-pull-review-submit'],
  ['review-hostname', ['api', '--hostname', 'github.com', reviews, '--method=POST', '--input=review.json'], ask, 'repository-pull-review-submit'],
  ['review-header', ['api', reviews, '--method', 'POST', '--input', 'review.json', '-H', 'Accept: application/vnd.github+json'], ask, 'review-api'],
  ['review-put', ['api', reviews, '--method', 'PUT', '--input', 'review.json'], ask, 'review-api'],
  ['review-list', ['api', reviews], allow, 'repository-rest-read-0'],
  ['review-other-repository', ['api', 'repos/acme/other/pulls/12/reviews', '--method', 'POST', '--input', 'review.json'], deny, null],
  ['review-traversal', ['api', 'repos/acme/widgets/pulls/12/../../../../acme/other/pulls/1/reviews', '--method', 'POST', '--input', 'review.json'], deny, null],
  ['branch-delete', ['api', '-X', 'DELETE', branch], ask, 'repository-branch-delete'],
  ['branch-delete-nested-name', ['api', 'repos/acme/widgets/git/refs/heads/fix/issue-54', '--method', 'DELETE'], ask, 'repository-branch-delete'],
  ['branch-delete-silent', ['api', '--silent', '-X', 'DELETE', branch], ask, 'repository-branch-delete'],
  ['tag-delete', ['api', '-X', 'DELETE', 'repos/acme/widgets/git/refs/tags/v1.0.0'], ask, 'review-api'],
  ['branch-update', ['api', '-X', 'PATCH', branch, '-f', 'sha=abc123', '-F', 'force=true'], ask, 'review-api'],
  ['branch-read', ['api', 'repos/acme/widgets/git/refs/heads/main'], allow, 'repository-rest-read-0'],
  ['branch-delete-other-repository', ['api', '-X', 'DELETE', 'repos/acme/other/git/refs/heads/feature-x'], deny, null],
];

export const githubRestWriteReasonCases = {
  schema_version: 1,
  cases: [
    ...['loose', 'recommended', 'strict'].flatMap((profile, index) => restWriteRows.map(([name, args, decisions]) => ({
      name: `rest-write-${name}-${profile}`, profile, argv: ['gh', ...args],
      variables: {repository: ['acme/widgets']}, expected: decisions[index],
    }))),
    // Without the repository setting the endpoint cannot be confined, so the
    // generic review decides.
    ...['loose', 'recommended', 'strict'].flatMap(profile => [
      {name: `rest-write-unscoped-review-${profile}`, profile,
        argv: ['gh', 'api', reviews, '--method', 'POST', '--input', 'review.json'], expected: 'ask'},
      {name: `rest-write-unscoped-branch-delete-${profile}`, profile,
        argv: ['gh', 'api', '-X', 'DELETE', branch], expected: 'ask'},
    ]),
  ],
};
