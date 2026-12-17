// Independent expectations for help on the commands that run programs.
// Testrun prints help for a flag before `--` and never starts the command.
const action = '{"action":"type","text":"hello"}';

// Help requests that 0.2.23 asked about.
export const helpForms = [
  ['suite', ['suite', 'run', '--help']],
  ['suite-short', ['suite', 'run', '-h']],
  ['suite-json', ['suite', 'run', '--json', '--help']],
  ['suite-leading-json', ['--json', 'suite', 'run', '--help']],
  ['suite-gap-json', ['suite', '--json', 'run', '--help']],
  ['suite-goal', ['suite', 'run', 'goals/login.md', '--help']],
  ['suite-options', ['suite', 'run', '--tag', 'smoke', '--jobs=2', '--update-snapshots', '-h']],
  ['suite-unknown-option', ['suite', 'run', '--acme-unlisted', '--help']],
  ['suite-unknown-value', ['suite', 'run', '--acme-unlisted', 'value', '-h']],
  // Testrun refuses a flag as this option's value, so nothing runs.
  ['suite-missing-value', ['suite', 'run', '--filter', '--help']],
  ['snapshot-unknown-option', ['snapshot', 'accept', '--acme-unlisted=value', '--help']],
  ['connect-unknown-option', ['connect', '--kind', 'command', '--acme-unlisted', '--help']],
  ['snapshot', ['snapshot', 'accept', '--help']],
  ['snapshot-short', ['snapshot', 'accept', '-h']],
  ['snapshot-options', ['snapshot', 'accept', '--name', 'home', '--help']],
  ['connect', ['connect', '--kind', 'terminal', '--help']],
  ['connect-first', ['connect', '-h', '--kind=command']],
  ['connect-program', ['connect', '--kind', 'command', '--program', '/workspace/acme/tool', '--help', '--', 'serve']],
  ['act', ['act', '--target', 'terminal:one', '--help']],
  ['act-leading', ['--target', 'mcp:one', 'act', action, '-h']],
  ['save', ['disconnect', '--save-goal', 'acme.goal', '--help']],
];

// Requests that run the command, or whose help flag Testrun reads otherwise.
const reviewed = [
  ['suite-run', ['suite', 'run']],
  ['suite-goal-run', ['suite', 'run', 'goals/login.md', '--update-snapshots']],
  ['suite-separator', ['suite', 'run', '--', '--help']],
  ['suite-attached-value', ['suite', 'run', '--filter=--help']],
  ['suite-goal-named-help', ['suite', 'run', 'help']],
  ['snapshot-accept', ['snapshot', 'accept']],
  ['snapshot-separator', ['snapshot', 'accept', '--', '-h']],
  ['connect-run', ['connect', '--kind', 'command', '--program', '/workspace/acme/tool']],
  ['connect-program-help', ['connect', '--kind', 'command', '--program', '/workspace/acme/tool', '--', '--help']],
  ['connect-program-help-short', ['connect', '--kind', 'command', '--program', '/workspace/acme/tool', '--', '-h']],
  ['act-run', ['act', '--target', 'terminal:one', action]],
  ['act-text-help', ['act', '--target', 'terminal:one', '{"action":"type","text":"--help"}']],
  ['save-run', ['disconnect', '--save-goal', 'acme.goal']],
];

// Forms that never asked.
const unchanged = [
  ['top-level', ['--help']],
  ['suite-group', ['suite', '--help']],
  ['help-command', ['help', 'suite', 'run']],
  ['device-connect', ['connect', '--target', 'android:acme', '--help']],
];

const executables = [['bare', 'testrun'], ['windows', 'testrun.exe'], ['home', '/home/acme/.local/bin/testrun']];
const rows = [
  ...helpForms.map(([id, args]) => [`allow-${id}`, args, 'allow']),
  ...reviewed.map(([id, args]) => [`ask-${id}`, args, 'ask']),
  ...unchanged.map(([id, args]) => [`unchanged-${id}`, args, 'allow']),
];

export const programHelpCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => executables.flatMap(([kind, executable]) =>
    rows.map(([id, args, expected]) =>
      ({name: `help-${kind}-${id}-${profile}`, profile, argv: [executable, ...args], expected})))),
};
