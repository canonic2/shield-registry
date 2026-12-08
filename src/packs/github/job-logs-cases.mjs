// Independent expected decisions for reading a completed job log with
// --allow-escape-sequences in GitHub 0.11.9 (shield-registry#30).
const profiles = ['loose', 'recommended', 'strict'];
const repository = ['acme/app', 'example/fork'];
const log = 'repos/acme/app/actions/jobs/456/logs';
const flag = '--allow-escape-sequences';
const all = decision => [decision, decision, decision];
const read = ['allow', 'allow', 'ask'];

// [name, arguments after `gh api`, [loose, recommended, strict], repository setting]
export const jobLogRequests = [
  ['flagged', [log, flag], read],
  ['flag-first', [flag, log], read],
  ['explicit-get', [log, flag, '-X', 'GET'], read],
  ['method-get', ['--method', 'GET', log, flag], read],
  ['github-host', [log, flag, '--hostname', 'github.com'], read],
  ['second-repository', ['repos/example/fork/actions/jobs/9/logs', flag], read],
  // The unflagged GET keeps its existing allowance in every profile.
  ['unflagged', [log], all('allow')],
  // Other repositories and hosts stay refused by the scope gate.
  ['other-repository', ['repos/acme/other/actions/jobs/456/logs', flag], all('deny')],
  ['other-host', [log, flag, '--hostname', 'ghe.example.com'], all('deny')],
  ['dot-segments', ['repos/acme/app/actions/jobs/456/../../../../other/x/logs', flag], all('deny')],
  // Everything else keeps API review.
  ['non-numeric-job', ['repos/acme/app/actions/jobs/latest/logs', flag], all('ask')],
  ['run-logs-archive', ['repos/acme/app/actions/runs/123/logs', flag], all('ask')],
  ['other-endpoint', ['repos/acme/app/issues', flag], all('ask')],
  ['post-method', [log, flag, '-X', 'POST'], all('ask')],
  ['request-field', [log, flag, '-f', 'a=b'], all('ask')],
  ['request-body', [log, flag, '--input', 'body.json'], all('ask')],
  ['custom-header', [log, flag, '-H', 'Accept: text/plain'], all('ask')],
  ['paginate', [log, flag, '--paginate'], all('ask')],
  ['include-headers', [log, flag, '-i'], all('ask')],
  // Without the repository setting there is no configured repository to read.
  ['unconfigured', [log, flag], all('ask'), null],
];

export function githubJobLogCases() {
  return {
    schema_version: 1,
    cases: profiles.flatMap((profile, index) => jobLogRequests.map(([name, args, decisions, setting = repository]) => ({
      name: `job-log-${name}-${profile}`, profile,
      ...(setting ? { variables: { repository: setting } } : {}),
      argv: ['gh', 'api', ...args], expected: decisions[index],
    }))),
  };
}
