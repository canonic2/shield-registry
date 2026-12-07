// Independent expected decisions for GitHub 0.11.17 (issue #57). Exporting the
// Codex prefix changes no Shield decision: an issue comment to a listed
// repository stays routine outside Strict, and repository scope still refuses
// unlisted or missing repositories.
const routine = ['allow', 'allow', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const repo = ['-R', 'acme/widgets'];

// [name, gh arguments, decisions, whether the issue-comment rule applies]
export const issueCommentRows = [
  ['body-file', ['issue', 'comment', '123', ...repo, '--body-file', '/tmp/comment.md'], routine, true],
  ['body', ['issue', 'comment', '123', '--repo', 'acme/widgets', '--body', 'Fixed in 0.11.17.'], routine, true],
  ['repo-equals', ['issue', 'comment', '--repo=acme/widgets', '7', '--body-file', 'comment.md'], routine, true],
  ['edit-last', ['issue', 'comment', '123', ...repo, '--edit-last', '--body', 'Updated.'], routine, true],
  ['unlisted-repository', ['issue', 'comment', '123', '-R', 'acme/other', '--body-file', '/tmp/comment.md'], deny, false],
  ['missing-repository', ['issue', 'comment', '123', '--body-file', '/tmp/comment.md'], deny, false],
  ['repository-case', ['issue', 'comment', '123', '-R', 'Acme/Widgets', '--body', 'x'], deny, false],
  // Other change commands keep their own rule and export no prefix.
  ['pr-comment', ['pr', 'comment', '12', ...repo, '--body', 'Looks good.'], routine, false],
  ['issue-close', ['issue', 'close', '123', ...repo, '--comment', 'Done.'], routine, false],
];

export const githubIssueCommentPrefixCases = {
  schema_version: 1,
  cases: [
    ...['loose', 'recommended', 'strict'].flatMap((profile, index) => issueCommentRows.map(([name, args, decisions]) => ({
      name: `issue-comment-${name}-${profile}`, profile, argv: ['gh', ...args],
      variables: {repository: ['acme/widgets']}, expected: decisions[index],
    }))),
    // Without the repository setting the dedicated rule is inactive and the
    // earlier change rule decides.
    ...['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `issue-comment-unscoped-${profile}`, profile,
      argv: ['gh', 'issue', 'comment', '123', ...repo, '--body', 'Thanks.'], expected: routine[index],
    })),
  ],
};
