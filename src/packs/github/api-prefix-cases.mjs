// Independent expected decisions for GitHub 0.11.24. The release adds the Codex
// prefix `gh api`; a prefix changes only where Codex runs a command, never
// Shield's decision. Rows with decisions are published fixtures; rows without
// are compared with 0.11.23 in the test.
const everywhere = ['allow', 'allow', 'allow'];
const deny = ['deny', 'deny', 'deny'];

// [name, gh arguments, decisions in loose/recommended/strict or null, the rule that
// must apply or null, whether the repository setting lists acme/widgets]
export const apiRows = [
  ['graphql-query', ['api', 'graphql', '-f', 'query=query { viewer { login } }'], null, null, true],
  ['rest-ref-listed', ['api', 'repos/acme/widgets/git/ref/heads/main', '--jq', '.object.sha'], everywhere, 'repository-rest-read-0', true],
  ['rest-ref-unlisted', ['api', 'repos/acme/other/git/ref/heads/main', '--jq', '.object.sha'], deny, null, true],

  // Compared with 0.11.23.
  ['rest-ref-unscoped', ['api', 'repos/acme/widgets/git/ref/heads/main', '--jq', '.object.sha'], null, null],
  ['rest-pulls-paginate', ['api', '--paginate', 'repos/acme/widgets/pulls'], null, null, true],
  ['job-log', ['api', 'repos/acme/widgets/actions/jobs/123/logs'], null, null, true],
  ['graphql-mutation-comment', ['api', 'graphql', '-f', 'query=mutation { addComment(input: {subjectId: "I_1", body: "x"}) { clientMutationId } }'], null, null],
  ['graphql-mutation-merge', ['api', 'graphql', '-f', 'query=mutation { mergePullRequest(input: {pullRequestId: "PR_1"}) { clientMutationId } }'], null, null],
  ['rest-delete-branch', ['api', '-X', 'DELETE', 'repos/acme/widgets/git/refs/heads/topic'], null, null, true],
  ['rest-post-review', ['api', '-X', 'POST', 'repos/acme/widgets/pulls/1/reviews', '-f', 'event=APPROVE'], null, null, true],
  ['rest-user', ['api', 'user'], null, null],
  ['api-help', ['api', '--help'], null, null],
];

const profiles = ['loose', 'recommended', 'strict'];
const scoped = {repository: ['acme/widgets']};

export function apiCase([name, args, , , repository], profile, expected) {
  return {name: `${name}-${profile}`, profile, argv: ['gh', ...args], ...(repository ? {variables: scoped} : {}), expected};
}

export const githubApiPrefixCases = {
  schema_version: 1,
  cases: profiles.flatMap((profile, index) => apiRows
    .filter(([, , decisions]) => decisions)
    .map(row => apiCase(row, profile, row[2][index]))),
};
