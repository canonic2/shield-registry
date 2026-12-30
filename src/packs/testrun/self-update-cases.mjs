// Independent expectations for Testrun 0.32.0's `testrun update` command.
// Updating downloads and replaces the installed executable and resources on the
// host, so it asks; `--check`, `--help` and `-h` leave the installation intact.
const cli = [
  ['update', ['update'], 'ask'],
  ['update-json', ['update', '--json'], 'ask'],
  ['leading-json', ['--json', 'update'], 'ask'],
  ['unknown-option', ['update', '--acme-unlisted'], 'ask'],
  ['separator-check', ['update', '--', '--check'], 'ask'],
  ['separator-help', ['update', '--', '--help'], 'ask'],
  ['target-then-check', ['update', '--target', '--check'], 'ask'],
  ['leading-target', ['--target', 'ios:acme', 'update'], 'ask'],
  ['check', ['update', '--check'], 'allow'],
  ['check-json', ['update', '--check', '--json'], 'allow'],
  ['leading-json-check', ['--json', 'update', '--check'], 'allow'],
  ['help', ['update', '--help'], 'allow'],
  ['help-short', ['update', '-h'], 'allow'],
  ['leading-json-help', ['--json', 'update', '--help'], 'allow'],
];

const executables = [
  ['bare', 'testrun'],
  ['windows', 'testrun.exe'],
  ['home', '/home/acme/.local/bin/testrun'],
];

const windowsExecutable = 'C:\\Tools\\testrun.exe';

export const selfUpdateCases = {
  schema_version: 2,
  cases: [
    ...executables.flatMap(([kind, exe]) =>
      cli.map(([name, args, expected]) => ({
        name: `self-update-${kind}-${name}`,
        argv: [exe, ...args],
        expected,
      }))),
    ...cli.map(([name, args, expected]) => ({
      name: `self-update-local-${name}`,
      argv: [windowsExecutable, ...args],
      settings: {windows_executable: windowsExecutable},
      expected,
    })),
  ],
};
