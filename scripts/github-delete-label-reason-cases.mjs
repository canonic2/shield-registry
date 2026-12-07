// Independent expected decisions for GitHub 0.11.21 (issue #64). Splitting the
// label deletion into its own rule changes only its reason: every deletion asks
// in Loose and Recommended and is denied in Strict, with or without the
// repository setting.
const label = 'deleteLabel(input: {id: "LA_kwDOAbCdEf8AAAAB"}) { clientMutationId }';
const comment = 'deleteIssueComment(input: {id: "IC_kwDOAbCdEf5xYz"}) { clientMutationId }';
const reviewComment = 'deletePullRequestReviewComment(input: {id: "PRRC_kwDOAbCdEf5xYz"}) { __typename }';

export const deletionRequests = [
  ['label', `mutation { ${label} }`],
  ['label-typename', 'mutation { deleteLabel(input: {id: "LA_kwDOAbCdEf8AAAAC"}) { __typename clientMutationId } }'],
  ['issue-comment', `mutation { ${comment} }`],
  ['review-comment', `mutation { ${reviewComment} }`],
  ['label-and-comment', `mutation { ${label} ${comment} }`],
];
const settings = [
  ['unscoped', {}],
  ['scoped', {repository: ['acme/web']}],
  ['scoped-ask', {repository: ['acme/web'], repository_writes: 'ask'}],
  ['scoped-profile', {repository: ['acme/web'], repository_writes: 'profile'}],
];
const decisions = {loose: 'ask', recommended: 'ask', strict: 'deny'};

export const githubDeleteLabelReasonCases = {
  schema_version: 1,
  cases: settings.flatMap(([mode, variables]) => Object.entries(decisions).flatMap(([profile, expected]) =>
    deletionRequests.map(([name, query]) => ({
      name: `delete-reason-${mode}-${name}-${profile}`, profile, variables,
      argv: ['gh', 'api', 'graphql', '-f', `query=${query}`], expected,
    })))),
};
