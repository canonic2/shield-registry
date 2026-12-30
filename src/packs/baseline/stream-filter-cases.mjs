import {shell} from '../shared/allow-by-default.mjs';

const next = 'NR==1{getline;print}';
const replace = 's/[,/]/_/g';
// A literal backslash immediately followed by a line feed, as passed to sed.
const line = '\\\n';
const split = `s/^\\(return\\)$/\\1${line}/`;
const rows = [
  ['awk-next', ['awk', next], 'allow'],
  ['awk-file', ['awk', next, 'README.md'], 'allow'],
  ['awk-field', ['awk', '-F:', 'FNR == 1 { getline ; print $2; }', 'README.md', 'package.json'], 'allow'],
  ['awk-regex', ['awk', '/<key>(Name|UUID)<\\/key>/{getline;print}'], 'allow'],
  ['awk-lines', ['awk', '{getline\nprint}'], 'allow'],
  ['awk-bare', ['awk', '{getline}'], 'allow'],
  ['awk-outside', ['awk', next, 'README.md', '../outside'], 'ask'],
  ['awk-protected', ['awk', next, '.aws/credentials'], 'ask'],
  ['awk-reassign', ['awk', 'NR==1{ARGV[1]=file;getline;print}'], 'ask'],
  ['awk-redirect', ['awk', 'NR==1{getline < file;print}'], 'ask'],
  ['awk-continuation', ['awk', `{getline${line}< file;print}`], 'ask'],
  ['awk-command', ['awk', '{"date" | getline;print}'], 'ask'],
  ['awk-variable', ['awk', 'NR==1{getline x;print x}'], 'ask'],
  ['awk-execute', ['awk', '{getline;system($0)}'], 'ask'],
  ['awk-output', ['awk', 'NR==1{getline;print > file}'], 'ask'],
  ['awk-pipe', ['awk', '{getline;print | "date"}'], 'ask'],
  ['awk-extra', ['awk', '{getline;print}{print > file}'], 'ask'],
  ['awk-no-separator', ['awk', '{getline print}'], 'ask'],
  ['sed-class', ['sed', '-E', replace], 'allow'],
  ['sed-negative', ['sed', '-E', 's/[^,/]+/_/g'], 'allow'],
  ['sed-subject', ['/usr/bin/sed', '-E', 's/.*[,/]OU=([^,/]+).*/\\1/'], 'allow'],
  ['sed-expression', ['sed', '-E', '-e', replace], 'allow'],
  ['sed-alt', ['sed', '-E', 's|[,/]|_|g'], 'allow'],
  ['sed-named', ['sed', '-E', replace, 'README.md'], 'ask'],
  ['sed-in-place', ['sed', '-i', '', replace, 'README.md'], 'ask'],
  ['sed-open', ['sed', 's/[,/_/g'], 'ask'],
  ['sed-ambiguous', ['sed', 's/[,/]/w target/g'], 'ask'],
  ['sed-flag', ['sed', 's/[,/]/_/ge'], 'ask'],
  ['sed-write', ['sed', 's/[,/]/_/w target'], 'ask'],
  ['sed-extra', ['sed', `${replace};r file`], 'ask'],
  ['sed-more', ['sed', '-e', replace, '-e', 'w target'], 'ask'],
  ['sed-script', ['sed', '-f', 'extra.sed', '-e', replace], 'ask'],
  ['sed-break', ['sed', '-i', '', split, 'README.md'], 'allow'],
  ['sed-break-stdin', ['sed', split], 'allow'],
  ['sed-break-file', ['sed', '-e', split, 'README.md'], 'allow'],
  ['sed-break-expression', ['sed', '-i', '', '-e', split, 'README.md'], 'allow'],
  ['sed-break-pipe', ['sed', `s|one|one${line}two|g`], 'allow'],
  ['sed-break-twice', ['sed', `s#one#one${line}two${line}three#g`], 'allow'],
  ['sed-break-outside', ['sed', '-i', '', split, 'README.md', '../outside'], 'deny'],
  ['sed-break-protected', ['sed', '-i', '', split, '.git/config'], 'deny'],
  ['sed-break-input', ['sed', split, '.ssh/config'], 'deny'],
  ['sed-break-literal', ['sed', 's/a/b\nw file/'], 'ask'],
  ['sed-break-even', ['sed', `s/a/b\\${line}w file/`], 'ask'],
  ['sed-break-pattern', ['sed', `s/a${line}/b/`], 'ask'],
  ['sed-break-translate', ['sed', `y/a/b${line}/`], 'ask'],
  ...['e', 'gw other', '\ne date', '\nr other', '\nw other', ';w other'].map((suffix, index) =>
    [`sed-break-extra-${index}`, ['sed', '-i', '', split + suffix, 'README.md'], 'ask']),
];

export const streamCases = [
  ...rows.map(([name, argv, expected]) => ({name: `stream-${name}`, argv, expected})),
  ...[
    ['awk', `awk '${next}'`, 'allow'],
    ['awk-input', `cat README.md | awk '${next}'`, 'allow'],
    ['awk-other', `awk '${next}' README.md ../outside`, 'ask'],
    ['awk-upstream', `security dump-keychain | awk '${next}'`, 'deny'],
    ['awk-downstream', `awk '${next}' | awk '{print > file}'`, 'ask'],
    ['sed', `sed -E '${replace}'`, 'allow'],
    ['sed-pipeline', `cat README.md | sed -E '${replace}'`, 'allow'],
    ['sed-pipe-write', `sed -E '${replace}' | sed 'w file'`, 'ask'],
    ['sed-break', `sed -i '' '${split}' README.md`, 'allow'],
    ['sed-break-exec', `sed -i '' '${split}e' README.md`, 'ask'],
  ].map(([name, source, expected]) => ({name: `stream-shell-${name}`, ...shell(source), expected})),
];
