export function githubRepositoryCaseCases() {
  const repository = ['owner-name/repo-name', 'Another/Repo'];
  const requests = [
    ['short-exact', ['-R', 'owner-name/repo-name'], true],
    ['short-mixed', ['-R', 'Owner-Name/Repo-Name'], false],
    ['long-exact', ['--repo', 'owner-name/repo-name'], true],
    ['long-mixed', ['--repo', 'Owner-Name/Repo-Name'], false],
    ['attached-mixed', ['--repo=Owner-Name/Repo-Name'], false],
    ['listed-mixed-exact', ['--repo', 'Another/Repo'], true],
    ['listed-mixed-lowercase', ['--repo', 'another/repo'], false],
    ['different-repository', ['--repo', 'owner-name/another'], false],
  ];
  const jobLogs = [
    ['get', ['repos/Another/Repo/actions/jobs/123/logs'], 'allow'],
    ['explicit-get', ['repos/Another/Repo/actions/jobs/123/logs', '-X', 'GET'], 'allow'],
    ['other-repo', ['repos/Another/Other/actions/jobs/123/logs'], 'deny'],
    ['delete', ['repos/Another/Repo/actions/jobs/123/logs', '-X', 'DELETE'], 'ask'],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...requests.map(([name, options, exact]) => ({
      name: `repository-case-${name}-${profile}`,
      profile,
      argv: ['gh', 'pr', 'list', ...options, '--state', 'all', '--head', 'feat/x', '--json', 'number'],
      variables: { repository },
      expected: exact ? 'allow' : 'deny',
    })),
    ...jobLogs.map(([name, args, expected]) => ({
      name: `job-logs-${name}-${profile}`, profile, argv: ['gh', 'api', ...args],
      variables: {repository}, expected,
    })),
  ]);
}
