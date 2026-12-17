// Independent decisions for Baseline 0.21.21. Unparsed forms of programs that
// only print, wait or hash run like programs no pack covers; known risky forms ask.
const allow = ['allow', 'allow', 'allow'];
const open = ['allow', 'allow', 'ask'];
const ask = ['ask', 'ask', 'ask'];

const rows = [
  // Reported: BSD -r seconds prints that epoch time.
  ['reported', ['date', '-r', '1797469278'], open],
  ['gnu-reference', ['date', '--reference=package.json', '+%s'], open],
  ['system-path', ['/bin/date', '-r', '0'], open],
  ['uname-unparsed', ['uname', '-o'], open],
  ['seq-unparsed', ['seq', '--acme-unknown', '10'], open],
  ['sleep-unparsed', ['sleep', '--acme-unknown', '1'], open],
  ['parsed-still-allowed', ['date', '-u'], allow],
  // Known risky forms keep their own rules.
  ['set-option', ['date', '-r', '0', '-s', 'now'], ask],
  ['set-first', ['date', '0101000026'], ask],
  ['set-long', ['date', '-u', '--set=2026-01-01'], ask],
  // Programs whose unknown forms can run code, write or reach the network still ask.
  ['bash-unparsed', ['bash', '--acme-unknown', 'build.sh'], ask],
  ['curl-unparsed', ['curl', '--acme-unknown', 'https://example.com'], ask],
  ['digest-unparsed', ['shasum', '--acme-unknown', 'package.json'], ask],
  ['ipconfig-set', ['ipconfig', 'set', 'en0', 'DHCP'], ask],
  ['pgrep-command-lines', ['pgrep', '-a', 'node'], ask],
];

export const unparsedHarmlessCases = rows.flatMap(([name, argv, decisions]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({name: `unparsed-${name}-${profile}`,
    profile, argv, expected: decisions[index]})));
