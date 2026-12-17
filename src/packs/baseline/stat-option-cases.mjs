// Independent decisions for Baseline 0.21.21. stat only prints file metadata.
const allow = ['allow', 'allow', 'allow'];

const rows = [
  // Reported: BSD `-t timefmt` formats `%Sm` in the `-f` output.
  ['reported', ['stat', '-f', '%N | modified=%Sm | bytes=%z', '-t', '%Y-%m-%dT%H:%M:%S%z', 'package.json'], allow],
  // Reported: `-t` after `-f` with several operands, including dot folders.
  ['several-files', ['stat', '-f', '%Sm %N', '-t', '%H:%M:%S', '.hub/receipts.json', '.claude/settings.json',
    'package.json'], allow],
  ['time-first', ['stat', '-t', '%Y', '-f', '%Sm', 'package.json'], allow],
  ['bsd-raw-format', ['stat', '-F', '-f', '%N', 'package.json'], allow],
  ['gnu-filesystem', ['stat', '--terse', '--file-system', '.'], allow],
  ['gnu-cached', ['stat', '--cached=never', '-c', '%s', 'package.json'], allow],
  ['system-path', ['/usr/bin/stat', '-t', '%F', '-f', '%Sm', 'package.json'], allow],
  ['listed', ['stat', '-f', '%z', 'package.json'], allow],
];

export const statOptionCases = {schema_version: 1, cases: rows.flatMap(([name, argv, decisions]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({name: `stat-options-${name}-${profile}`,
    profile, argv, expected: decisions[index]})))};
