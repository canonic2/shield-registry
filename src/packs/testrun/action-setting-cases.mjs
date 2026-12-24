// Independent expected decisions for Testrun's program, suite and snapshot
// settings. Saving a goal keeps its review with every value.
import {settingCases} from '../shared/action-settings.mjs';
import {binding} from './trusted-cases.mjs';

const mcp = (tool, args) => ({mcp: binding(), input: {kind: 'mcp', server: 'testrun', tool, arguments: args, original_input: {}}});
const executables = [['bare', 'testrun'], ['windows', 'testrun.exe'], ['home', '/home/acme/.local/bin/testrun']];
const cli = rows => executables.flatMap(([kind, executable]) =>
  rows.map(([name, args, result]) => [`${kind}-${name}`, {argv: [executable, ...args]}, result]));
// Fixtures run with the registry checkout as project and approved root.
const root = '.';

export const actionSettingCases = settingCases('setting', ['program_input', 'program_connections', 'suite_runs', 'snapshot_updates'], {
  follows: [
    ...cli([
      ['connect-command', ['connect', '--kind=command', '--program', '/workspace/acme/tool'], 'program_connections'],
      ['connect-terminal', ['connect', '--kind', 'terminal', '--program', 'acme', '--', 'init', '--help'], 'program_connections'],
      ['connect-mcp', ['connect', '--kind', 'mcp', '--url', 'https://example.com/mcp'], 'program_connections'],
      ['suite', ['suite', 'run'], 'suite_runs'],
      ['suite-goals', ['--json', 'suite', 'run', 'goals/login.md', '--tag', 'smoke', '--jobs=2'], 'suite_runs'],
      ['suite-report', ['suite', 'run', '--report-dir', 'test-results'], 'suite_runs'],
      ['snapshot-accept', ['snapshot', 'accept', '--name', 'home'], 'snapshot_updates'],
    ]),
    ['mcp-connect-terminal', mcp('connect', {kind: 'terminal', program: 'acme'}), 'program_connections'],
    ['mcp-connect-url', mcp('connect', {kind: 'mcp', url: 'https://example.com/mcp'}), 'program_connections'],
    ['mcp-suite', mcp('suite_run', {root}), 'suite_runs'],
    ['mcp-suite-goals', mcp('suite_run', {root, goals: ['goals/login.md'], reportDir: `${root}/test-results`}), 'suite_runs'],
    ['mcp-snapshot-accept', mcp('snapshot_accept', {root}), 'snapshot_updates'],
  ],
  always: [
    ...cli([
      ['suite-report-outside', ['suite', 'run', '--report-dir', '/outside/results'], 'ask'],
      ['suite-root-outside', ['suite', 'run', '--root=/outside/acme'], 'ask'],
      ['suite-goal-outside', ['suite', 'run', '/outside/goals'], 'ask'],
      ['suite-config-outside', ['suite', 'run', '--config', '/outside/testrun.yml'], 'ask'],
      ['snapshot-root-outside', ['snapshot', 'accept', '--root', '/outside/acme'], 'ask'],
      ['suite-help', ['suite', 'run', '--help'], 'allow'],
      ['save-goal', ['disconnect', '--target', 'terminal:one', '--save-goal', 'acme.goal'], 'ask'],
      ['connect-browser', ['connect', '--engine', 'chrome'], 'allow'],
    ]),
    ['mcp-suite-report-outside', mcp('suite_run', {root, reportDir: '/outside/results'}), 'ask'],
    ['mcp-suite-root-outside', mcp('suite_run', {root: '/outside/acme'}), 'ask'],
    ['mcp-suite-goal-outside', mcp('suite_run', {root, goals: ['goals/login.md', '/outside/goals']}), 'ask'],
    ['mcp-snapshot-root-outside', mcp('snapshot_accept', {root: '/outside/acme'}), 'ask'],
    ['mcp-save-goal', mcp('disconnect', {targetId: 'terminal:one', saveGoal: 'acme.goal'}), 'ask'],
  ],
});

// Updating snapshots during a run needs both answers.
const updates = [
  ...executables.map(([kind, executable]) => [kind, {argv: [executable, 'suite', 'run', 'goals/login.md', '--update-snapshots']}]),
  ['mcp', mcp('suite_run', {root, updateSnapshots: true})],
];
actionSettingCases.cases.push(...updates.flatMap(([kind, request]) => [
  ['default', undefined, 'allow'],
  ['suite-ask', {suite_runs: 'ask'}, 'ask'],
  ['snapshot-ask', {snapshot_updates: 'ask'}, 'ask'],
].map(([form, settings, expected]) =>
  ({name: `setting-update-${form}-${kind}`, ...request, ...(settings ? {settings} : {}), expected}))));

/** Retained fixtures whose review now follows a setting. */
export const nowAllowed = [
  'program-command-connect-home-recommended', 'program-mcp-http-target-recommended', 'program-snapshot-accept-recommended',
  'program-suite-run-recommended', 'program-terminal-connect-recommended',
  ...['bare', 'windows', 'home'].flatMap(kind => [
    ...['connect-program-help', 'connect-program-help-short', 'connect-run', 'snapshot-accept', 'snapshot-separator',
      'suite-attached-value', 'suite-goal-named-help', 'suite-goal-run', 'suite-run', 'suite-separator']
      .map(name => `help-${kind}-ask-${name}-recommended`),
    ...['default', 'allow', 'ask'].flatMap(form => ['command-connect', 'suite-run', 'terminal-connect']
      .map(name => `input-${form}-${kind}-ask-${name}`)),
  ]),
];
