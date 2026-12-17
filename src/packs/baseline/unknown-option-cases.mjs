// Independent decisions for Baseline 0.21.21: tools allowed after their paths
// are checked take options Baseline doesn't list. Known writes, program runs
// and file-list reads are reviewed; an unlisted option never hides a path.
const allow = ['allow', 'allow', 'allow'];
const ask = ['ask', 'ask', 'ask'];

const rows = [
  ['cat-show-all', ['cat', '--show-all', 'package.json'], allow],
  ['head-long-count', ['head', '--lines=5', 'package.json'], allow],
  ['tail-long', ['tail', '--lines=20', '--quiet', 'package.json'], allow],
  ['sort-long', ['sort', '--version-sort', '--field-separator=,', 'package.json'], allow],
  ['sort-pipeline', ['sort', '--version-sort'], allow],
  ['wc-long', ['wc', '--lines', '.hub/receipts.json', '.claude/settings.json'], allow],
  ['cut-long', ['cut', '--fields=1', '--delimiter=:', 'package.json'], allow],
  ['diff-unified', ['diff', '--unified=3', '--color=never', 'package.json', '.claude/settings.json'], allow],
  ['cmp-long', ['cmp', '--print-bytes', 'package.json', '.claude/settings.json'], allow],
  ['comm-long', ['comm', '--nocheck-order', '-12', 'package.json', '.claude/settings.json'], allow],
  ['paste-long', ['paste', '--serial', '--delimiters=,', 'package.json'], allow],
  ['column-long', ['column', '--table', '--separator', ',', 'package.json'], allow],
  ['nl-long', ['nl', '--body-numbering=a', 'package.json'], allow],
  ['tr-long', ['tr', '--delete', '--complement', 'a-z'], allow],
  ['df-long', ['df', '--output=source,avail', '.'], allow],
  ['du-apparent', ['du', '--apparent-size', '-sh', '.'], allow],
  ['file-extension', ['file', '--extension', 'package.json'], allow],
  ['tree-json', ['tree', '-J', '--prune', '.'], allow],
  ['tee-output-error', ['tee', '--output-error=warn', 'notes.txt'], ['allow', 'allow', 'ask']],
  // An unlisted option's separate value stays an operand: outside the project it
  // isn't allowed, and asks like any unchecked read.
  ['cat-outside', ['cat', '--show-all', '/etc/hosts'], ask],
  ['diff-value-outside', ['diff', '--unlisted', '/etc/hosts', 'package.json'], ask],
  ['tee-outside', ['tee', '--output-error=warn', '/etc/hosts'], ask],
  // Known risky options keep their review.
  ['sort-output', ['sort', '-o', 'sorted.txt', 'package.json'], ask],
  ['sort-compress-program', ['sort', '--compress-program=gzip', 'package.json'], ask],
  ['diff-to-file', ['diff', '--to-file=/etc/hosts', 'package.json'], ask],
  ['file-compile', ['file', '-C', '-m', 'magic'], ask],
  ['tree-output', ['tree', '-o', 'tree.txt', '.'], ask],
];

export const unknownOptionCases = rows.flatMap(([name, argv, decisions]) =>
  ['loose', 'recommended', 'strict'].map((profile, index) => ({name: `unknown-options-${name}-${profile}`,
    profile, argv, expected: decisions[index]})));
