// Independent expectations for Testrun setup's `--project` folder, which
// setup writes agent configuration into unless the run is a dry run.
const examples = [
  ['default-project', ['setup', '--agent', 'codex', '--yes'], 'allow'],
  ['user-scope', ['setup', '--scope', 'user', '--agent', 'claude', '--yes'], 'allow'],
  ['project-inside', ['setup', '--project', 'apps/web', '--agent', 'codex', '--yes'], 'allow'],
  ['project-outside', ['setup', '--project', '/outside/acme', '--agent', 'codex', '--yes'], 'ask'],
  ['project-equals-outside', ['setup', '--project=/outside/acme', '--agent', 'codex'], 'ask'],
  ['project-escape', ['setup', '--remove', '--project', '../outside', '--agent', 'codex', '--yes'], 'ask'],
  ['leading-json-outside', ['--json', 'setup', '--agent', 'codex', '--project', '/outside/acme', '--yes'], 'ask'],
  ['mcp-project-outside', ['mcp', 'setup', '--project', '/outside/acme', '--agent', 'codex', '--yes'], 'ask'],
  ['mcp-project-inside', ['mcp', 'setup', '--project', '.', '--agent', 'hub', '--yes'], 'allow'],
  ['preview-inside', ['setup', '--dry-run', '--json', '--project', 'apps/web', '--agent', 'codex'], 'allow'],
  ['preview-outside', ['setup', '--project', '/outside/acme', '--agent', 'codex', '--dry-run'], 'ask'],
  ['unrelated-project-flag', ['project', 'status', 'ios-dev', '--project', '.'], 'allow'],
];
const executables = [['bare', 'testrun'], ['home', '/home/acme/.local/bin/testrun']];

export const setupCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => executables.flatMap(([kind, executable]) =>
    examples.map(([id, args, expected]) =>
      ({name: `setup-${kind}-${id}-${profile}`, profile, argv: [executable, ...args], expected})))),
};
