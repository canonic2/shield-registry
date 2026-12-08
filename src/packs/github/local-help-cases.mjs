export function githubLocalHelpCases() {
  const permitted = [
    ['issue-edit-long', ['issue', 'edit', '--help']],
    ['issue-edit-short', ['issue', 'edit', '-h']],
    ['api-long', ['api', '--help']],
    ['api-short', ['api', '-h']],
    ['issue-edit-topic', ['help', 'issue', 'edit']],
    ['api-topic', ['help', 'api']],
  ];
  const refused = [
    ['issue-edit-operand', ['issue', 'edit', '23', '--help']],
    ['issue-edit-mutation', ['issue', 'edit', '23', '--add-label', 'P2']],
    ['issue-edit-other-repository', ['issue', 'edit', '--repo', 'other/web', '--help']],
    ['api-method', ['api', '--help', '--method', 'POST']],
    ['api-other-repository', ['api', 'repos/other/web/issues', '--help']],
    ['api-topic-extra-operand', ['help', 'api', 'repos/other/web/issues']],
    ['issue-edit-topic-extra-flag', ['help', 'issue', 'edit', '--help']],
    ['unknown-topic', ['help', 'acme-extension']],
    ['unknown-command', ['acme-extension', '--help']],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...[
      ['issue-view', ['issue', 'view', '297', '-R', 'acme/web', '--json', 'title,body,labels,state,url'], 'allow'],
      ['pr-view', ['pr', 'view', '-R', 'acme/web', '23', '--json', 'title,body'], 'allow'],
      ['issue-view-unlisted-repo', ['issue', 'view', '297', '-R', 'other/web'], 'deny'],
      ['issue-view-no-repo', ['issue', 'view', '297'], 'deny'],
    ].map(([name, args, expected]) => ({
      name: `codex-tracker-read-${name}-${profile}`, profile,
      argv: ['gh', ...args], expected, variables: { repository: ['acme/web'] },
    })),
    ...permitted.flatMap(([name, args]) => [true, false].map(scoped => ({
      name: `local-help-${name}-${scoped ? 'scoped' : 'unscoped'}-${profile}`,
      profile, argv: ['gh', ...args], expected: 'allow',
      ...(scoped ? { variables: { repository: ['acme/web'] } } : {}),
    }))),
    ...refused.map(([name, args]) => ({
      name: `local-help-${name}-scoped-${profile}`, profile,
      argv: ['gh', ...args], expected: 'deny', variables: { repository: ['acme/web'] },
    })),
    {
      name: `local-help-issue-edit-listed-repository-scoped-${profile}`, profile,
      argv: ['gh', 'issue', 'edit', '--repo', 'acme/web', '--help'],
      expected: 'ask', variables: { repository: ['acme/web'] },
    },
  ]);
}
