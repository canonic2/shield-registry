const rows = [
  ['full', ['run', 'rerun', '123456', '--repo', 'acme/registry'], ['allow', 'allow', 'ask']],
  ['failed', ['run', 'rerun', '123456', '--failed', '--repo', 'acme/registry'], ['allow', 'allow', 'ask']],
  ['short-repo', ['run', 'rerun', '-R', 'acme/app', '123456'], ['allow', 'allow', 'ask']],
  ['leading-repo', ['run', '--repo=acme/registry', 'rerun', '--failed', '123456'], ['allow', 'allow', 'ask']],
  ['implicit-repo', ['run', 'rerun', '123456']],
  ['other-repo', ['run', 'rerun', '123456', '--repo', 'outside/registry']],
  ['other-host', ['run', 'rerun', '123456', '-R', 'outside.example/acme/registry']],
  ['repo-override', ['run', '-R', 'acme/app', 'rerun', '123456', '--repo', 'outside/registry']],
  ['repo-override-reversed', ['run', 'rerun', '123456', '--repo', 'outside/registry', '-R', 'acme/app']],
  ['missing-id', ['run', 'rerun', '--repo', 'acme/registry']],
  ['extra-id', ['run', 'rerun', '123456', '123457', '--repo', 'acme/registry']],
  ['zero-id', ['run', 'rerun', '0', '--repo', 'acme/registry']],
  ['url-id', ['run', 'rerun', 'https://github.com/acme/registry/actions/runs/123456', '--repo', 'acme/registry']],
  ['job', ['run', 'rerun', '123456', '--job', '654321', '--repo', 'acme/registry']],
  ['debug', ['run', 'rerun', '123456', '--debug', '--repo', 'acme/registry']],
  ['repo-after-separator', ['run', 'rerun', '123456', '--', '--repo', 'acme/registry']],
  ['without-setting', ['run', 'rerun', '123456', '--repo', 'acme/registry'], ['ask', 'ask', 'ask'], {}],
  ['watch', ['run', 'watch', '123456', '--repo', 'acme/registry'], ['allow', 'allow', 'allow']],
  ['view', ['run', 'view', '123456', '--repo', 'acme/registry'], ['allow', 'allow', 'allow']],
];

export const githubRunRerunCases = {
  schema_version: 1,
  cases: rows.flatMap(([name, args, decisions = ['deny', 'deny', 'deny'], variables = {repository: ['acme/app', 'acme/registry']}]) =>
    ['loose', 'recommended', 'strict'].map((profile, index) => ({
      name: `run-rerun-${name}-${profile}`, profile, variables, argv: ['gh', ...args], expected: decisions[index],
    }))),
};
