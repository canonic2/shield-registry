// Independent expected decisions for Git 0.13.7, in the order loose,
// recommended, strict. The published rows hold whatever the files are; rows
// that need real files run in a test-owned project.
const ask = ['ask', 'ask', 'ask'];
const read = ['allow', 'allow', 'ask'];
const check = ['git', 'diff', '--no-index', '--check'];

const rows = [
  ['outside-file', [...check, '/dev/null', '/outside/new.txt'], ask],
  ['outside-pair', [...check, '/outside/old.txt', '/outside/new.txt'], ask],
  ['protected-file', [...check, '/dev/null', '.git/config'], ask],
  ['null-only', [...check, '/dev/null'], ask],
  ['null-twice', [...check, '/dev/null', '/dev/null'], ask],
  ['other-device', [...check, '/dev/zero', 'README.md'], ask],
];

export const projectRows = [
  ['new-file', [...check, '/dev/null', 'src/new.txt'], read],
  ['new-file-order', ['git', 'diff', '--check', '--no-index', '/dev/null', 'src/new.txt'], read],
  ['new-file-separator', [...check, '--', '/dev/null', 'src/new.txt'], read],
  ['new-file-no-programs', [...check, '/dev/null', '--no-ext-diff', 'src/new.txt'], read],
  ['new-file-no-pager', ['git', '--no-pager', 'diff', '--no-index', '--check', '/dev/null', 'src/new.txt'], read],
  ['new-file-chdir', ['git', '-C', 'src', 'diff', '--no-index', '--check', '/dev/null', 'new.txt'], read],
  ['pair', [...check, 'src/old.txt', 'src/new.txt'], read],
  ['stat', ['git', 'diff', '--no-index', '--stat', '--no-ext-diff', '--no-textconv', 'src/old.txt', 'src/new.txt'], read],
  ['output', [...check, '--output=report', '/dev/null', 'src/new.txt'], ask],
  ['late-output', [...check, '/dev/null', '--output=report', 'src/new.txt'], ask],
  ['external-diff', [...check, '/dev/null', '--ext-diff', 'src/new.txt'], ask],
  ['textconv', [...check, '--textconv', 'src/old.txt', 'src/new.txt'], ask],
  ['folder', [...check, '/dev/null', 'src'], ask],
  ['protected', [...check, '/dev/null', '.env'], ask],
  ['outside', [...check, '/dev/null', '../new.txt'], ask],
  ['three-files', [...check, '/dev/null', 'src/old.txt', 'src/new.txt'], ask],
  ['full-diff', ['git', 'diff', '--no-index', '/dev/null', 'src/new.txt'], ask],
];

export const casesFor = entries => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  entries.map(([name, argv, decisions]) => ({name: `no-index-check-${name}-${profile}`, profile, argv, expected: decisions[index]})))});
export const noIndexCheckCases = casesFor(rows);
