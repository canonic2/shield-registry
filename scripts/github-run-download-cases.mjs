const repo = ['-R', 'acme/web'];
const name = ['--name', 'deployment-evidence'];
const command = ['run', 'download'];
const runId = '123456789';

export function githubRunDownloadCases(folder) {
  const dir = ['--dir', folder ?? 'evidence'];
  const valid = [runId, ...repo, ...name, ...dir];
  const requests = [
    ['no-allowlist', valid, {}],
    ['unlisted-repository', [runId, '-R', 'outside/web', ...name, ...dir]],
    ['conflicting-repository', [...valid, '--repo', 'outside/web']],
    ['no-repository', [runId, ...name, ...dir]],
    ['no-run', [...repo, ...name, ...dir]],
    ['run-url', ['https://github.com/acme/web/actions/runs/123456789', ...repo, ...name, ...dir]],
    ['no-name', [runId, ...repo, ...dir]],
    ['empty-name', [runId, ...repo, '--name', '', ...dir]],
    ['pattern', [...valid, '--pattern', '*']],
    ['wildcard-name', [runId, ...repo, '--name', 'deployment-*', ...dir]],
    ['multiple-names', [...valid, '-n', 'another-artifact']],
    ['multiple-names-with-equals', [runId, '--repo=acme/web', '--name=deployment-evidence', '-n', 'another-artifact', ...dir]],
    ['multiple-names-with-attached-short', [runId, '-Racme/web', '-ndeployment-evidence', '-n', 'another-artifact', ...dir]],
    ['no-directory', [runId, ...repo, ...name]],
    ['repeated-directory', [...valid, '-D', 'another-folder']],
    ['separator', [...valid, '--']],
    ['outside', [runId, ...repo, ...name, '--dir', '..']],
    ['protected', [runId, ...repo, ...name, '--dir', '.git']],
  ];
  const cases = [];
  for (const profile of ['loose', 'recommended', 'strict']) {
    const add = (label, argv, expected, variables = { repository: ['acme/web'] }) =>
      cases.push({ name: `run-download-${label}-${profile}`, profile, variables, argv: ['gh', ...argv], expected });
    for (const [label, args, variables] of requests) add(label, [...command, ...args], 'deny', variables);
    if (folder) {
      add('approved', [...command, ...valid], 'ask');
      add('options-first', [...command, '-D', folder, '-n', 'Deployment evidence', ...repo, runId], 'ask');
      add('leading-repository', [...repo, ...command, runId, ...name, ...dir], 'ask');
      add('project-root', [...command, runId, ...repo, ...name, '--dir', '.'], 'deny');
    }
  }
  return { schema_version: 1, cases };
}
