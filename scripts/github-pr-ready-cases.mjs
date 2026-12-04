export function githubPrReadyCases() {
  const repo = ['-R', 'acme/app'];
  const pr = ['pr', 'ready'];
  const repository = ['acme/app', 'acme/app-private'];
  const requests = [
    ['ready', [...pr, '162', ...repo], true],
    ['undo', [...pr, '188', ...repo, '--undo'], true],
    ['options-first', [...pr, '--repo=acme/app-private', '--undo', '188'], true],
    ['other-repository', [...pr, '162', '-R', 'other/app', '--undo'], false],
    ['conflicting-repository', [...pr, '162', ...repo, '--repo=other/app'], false],
    ['implicit-repository', [...pr, '162', '--undo'], false],
    ['implicit-pr', [...pr, ...repo], false],
    ['url', [...pr, 'https://github.com/other/app/pull/162', ...repo], false],
    ['branch', [...pr, 'feat/update', ...repo], false],
    ['two-prs', [...pr, '162', '188', ...repo], false],
    ['unknown-option', [...pr, '162', ...repo, '--unknown'], false],
    ['issue-ready', ['issue', 'ready', '162', ...repo], false],
    ['release-ready', ['release', 'ready', '162', ...repo], false],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile =>
    requests.flatMap(([name, args, permitted]) => [
      { name: `pr-ready-${name}-unscoped-${profile}`, profile, argv: ['gh', ...args], expected: 'ask' },
      { name: `pr-ready-${name}-scoped-${profile}`, profile, argv: ['gh', ...args],
        variables: { repository }, expected: permitted ? (profile === 'strict' ? 'ask' : 'allow') : 'deny' },
    ]));
}
