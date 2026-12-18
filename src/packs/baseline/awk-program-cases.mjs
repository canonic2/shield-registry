// Independent decisions for Baseline 0.21.24 inline awk programs (issue #108).
// A string is a Bash command, an array an argv.
const rows = [
  // Programs that only filter text, reading approved files or standard input.
  ['print-field', ['awk', '{print $1}', 'README.md'], 'allow'],
  ['match-next', ['awk', '/acme/{print "x"; next} {print}', 'README.md'], 'allow'],
  ['variable', ['awk', '-v', 'f=acme', '{print f}', 'README.md'], 'allow'],
  ['separator-variable', ['awk', '-F:', '-v', 'n=2', '-v', 'f=acme', '$1 == f {print $n}', 'README.md'], 'allow'],
  ['substitute', ['awk', 'NR >= 3 {sub(/acme/, "corp"); print}', 'README.md'], 'allow'],
  ['range', ['awk', 'NR==1, NR==5', 'README.md'], 'allow'],
  ['printf', ['awk', '{printf "%s\\n", $2}', 'README.md'], 'allow'],
  ['multiline', ['awk', 'BEGIN {n = 0}\n/acme/ {n++}\nEND {print n}', 'README.md'], 'allow'],
  ['begin-only', ['awk', 'BEGIN{print 1+2}'], 'allow'],
  ['system-path', ['/usr/bin/awk', '{print}', 'README.md'], 'allow'],
  ['pipeline', 'sort README.md | awk \'/acme/{print $1}\'', 'allow'],
  ['pipeline-variable', 'cat README.md | awk -v f=acme \'index($0, f) {print}\'', 'allow'],
  // Forms with other effects.
  ['write', ['awk', '{print > "out.txt"}', 'README.md'], 'ask'],
  ['append', ['awk', '{print >> "out.txt"}', 'README.md'], 'ask'],
  ['write-field', ['awk', '{print $1>$2}', 'README.md'], 'ask'],
  ['system', ['awk', 'BEGIN{system("id")}'], 'ask'],
  ['pipe-to', ['awk', '{print | "sh"}', 'README.md'], 'ask'],
  ['pipe-from', ['awk', 'BEGIN{"date" | getline d; print d}'], 'ask'],
  ['getline-file', ['awk', 'BEGIN{while ((getline line < "/etc/hosts") > 0) print line}'], 'ask'],
  ['argv', ['awk', 'BEGIN{ARGV[1]="/etc/hosts"; ARGC=2} {print}'], 'ask'],
  ['environ', ['awk', 'BEGIN{print ENVIRON["HOME"]}'], 'ask'],
  ['indirect', ['awk', 'function f(c){print c} BEGIN{g="f"; @g("id")}'], 'ask'],
  ['include', ['awk', '@include "acme.awk"', 'README.md'], 'ask'],
  ['program-file', ['awk', '-f', 'acme.awk', 'README.md'], 'ask'],
  ['profile', ['awk', '-p', '{print}', 'README.md'], 'ask'],
  ['dash-program', ['awk', '--', '{print > "out.txt"}', 'README.md'], 'ask'],
  ['pipeline-write', 'cat README.md | awk \'{print > "out.txt"}\'', 'ask'],
  // Comparisons and alternations the pack can't tell from redirection and pipes.
  ['compare', ['awk', '$3 > 100', 'README.md'], 'ask'],
  ['alternation', ['awk', '/acme|corp/', 'README.md'], 'ask'],
  // File operands are still checked.
  ['outside', ['awk', '/acme/{print}', '/outside/acme.txt'], 'ask'],
  ['parent', ['awk', '/acme/{print}', '../acme.txt'], 'ask'],
  ['protected', ['awk', '-v', 'f=acme', '{print f}', '.ssh/config'], 'ask'],
  ['one-outside', ['awk', '/acme/{print}', 'README.md', '/outside/acme.txt'], 'ask'],
  ['print-outside', ['awk', '{print $1}', '/outside/acme.txt'], 'deny'],
];

const input = command => Array.isArray(command)
  ? {kind: 'argv', executable: command[0], arguments: command.slice(1), original_input: {}}
  : {kind: 'shell', dialect: 'bash', dialect_version: null, source: command, original_input: {}};
export const awkProgramCases = {schema_version: 2,
  cases: rows.map(([name, command, expected]) => ({name: `awk-program-${name}`, expected, input: input(command)}))};
