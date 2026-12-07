const repository = ['-R', 'acme/web'];
const command = ['gh', 'run', 'download'];
const run = '123456789';

export function githubRunDownloadAllCases({ checkWorkingFolder = false } = {}) {
  const cases = [];
  for (const profile of ['loose', 'recommended', 'strict']) {
    const add = (label, expected, args, variables = { repository: ['acme/web'] }) =>
      cases.push({ name: `download-all-${label}-${profile}`, profile, variables, argv: [...command, ...args], expected });
    if (checkWorkingFolder) {
      for (const [folder, expected] of [['evidence', 'ask'], ['.git', 'deny'], ['outside', 'deny']]) {
        const source = `cd ${folder} && gh run download ${run} -R acme/web`;
        cases.push({ name: `download-all-cwd-${folder}-${profile}`, profile,
          variables: { repository: ['acme/web'] }, input: { kind: 'shell', source, dialect: 'posix', dialect_version: null, original_input: {} }, expected });
      }
      continue;
    }
    add('explicit', 'ask', [run, ...repository, '--dir', 'evidence']);
    add('options-first', 'ask', ['--repo', 'acme/web', '-D', 'evidence', run]);
    add('project-root-default', 'deny', [run, ...repository]);
    add('project-root-explicit', 'deny', [run, ...repository, '-D', '.']);
    add('outside', 'deny', [run, ...repository, '-D', '..']);
    add('protected', 'deny', [run, ...repository, '-D', '.git']);
    add('unconfigured', 'deny', [run, ...repository, '-D', 'evidence'], {});
    add('unlisted', 'deny', [run, '-R', 'outside/web', '-D', 'evidence']);
    add('no-repository', 'deny', [run, '-D', 'evidence']);
    add('no-run', 'deny', [...repository, '-D', 'evidence']);
    add('invalid-run', 'deny', ['latest', ...repository, '-D', 'evidence']);
    add('repeated-repository', 'deny', [run, ...repository, '--repo', 'acme/web', '-D', 'evidence']);
    add('repeated-directory', 'deny', [run, ...repository, '-D', 'evidence', '--dir', '.git']);
    add('wildcard-flag', 'deny', [run, ...repository, '--pattern', '*', '-D', 'evidence']);
  }
  return { schema_version: 1, cases };
}
