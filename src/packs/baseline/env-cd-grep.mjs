// Baseline 0.21.31 additions for issues #173, #174 and #175:
// - #173: Allow any number of `NAME=VALUE` assignments before a command with
//   `env`, while keeping assignment-only invocations (which print the
//   environment) at Ask.
// - #174: Keep `navigate-cd` bounded to approved writable folders so later
//   commands cannot execute from a read-only dependency tree, and guide agents
//   to pass absolute read operands from the project instead.
// - #175: Allow `grep -C NUM` and `grep --context NUM` with a separate count
//   while checking every file operand and `-f` pattern file against approved
//   read folders and keeping bare `-C`/`--context`, `-R` and protected paths
//   denied.
import {findEntry} from '../shared/action-settings.mjs';
import {bothForms, regex, shell} from '../shared/allow-by-default.mjs';

const envExecutables = ['env', '/bin/env', '/usr/bin/env'];
const assignment = regex('[A-Za-z_][A-Za-z0-9_]*=(?s:.*)');
// `env` treats any argument containing `=` before the command as an assignment.
const anyAssignment = regex('(?s)[^=]*=.*');

export const envRules = ['env-assignments', 'review-env-assignments-only'];
export const removedEnvRules = Array.from({length: 8}, (_, index) => `env-assignments-${index + 1}`);

export function envAssignments(rules) {
  for (let index = rules.length - 1; index >= 0; index -= 1)
    if (removedEnvRules.includes(rules[index].id)) rules.splice(index, 1);
  rules.push(
    {
      id: 'env-assignments',
      conditions: {
        domain: 'argv',
        executable: {one_of: envExecutables},
        arguments: {kind: 'sequence', prefix: [assignment], rest: {kind: 'any'}},
      },
      reason: 'Set variables for a command, which Shield decides on its own.',
      decision: 'allow',
    },
    {
      id: 'review-env-assignments-only',
      conditions: {
        domain: 'argv',
        executable: {one_of: envExecutables},
        arguments: {kind: 'sequence', prefix: [assignment], rest: {kind: 'each', match: anyAssignment}},
      },
      reason: 'Running env with assignments and no command prints the environment.',
      decision: 'ask',
      guidance: {
        message: 'Pass a command after the variable assignments, or write the assignments directly before the command without env.',
      },
    },
  );
}

export function cdReadOnlyGuidance(rules) {
  const navigate = findEntry(rules, 'navigate-cd');
  navigate.on_unmet = {
    decision: 'ask',
    message: 'Change to one named folder inside the project or another approved writable folder, or approve this change of folder. For a read-only folder, stay in the project and pass the absolute path directly to read commands such as rg or cat.',
    alternatives: [
      'rg PATTERN /path/to/read-only/file',
      'cat /path/to/read-only/file',
    ],
  };
}

export const grepContextRules = [
  'read-grep-context-stdin',
  'read-grep-context-files',
  'read-grep-context-explicit-c-stdin',
  'read-grep-context-explicit-long-stdin',
  'read-grep-context-explicit-c-files',
  'read-grep-context-explicit-long-files',
  'read-grep-context-separated',
  'deny-grep-context',
];

export const replacedGrepCases = [
  'grep-bare-context-recommended',
  'grep-bare-long-context-recommended',
];

const baseGrepFlags = [
  '-E', '--extended-regexp', '-F', '--fixed-strings', '-G', '--basic-regexp', '-P', '--perl-regexp',
  '-i', '--ignore-case', '--no-ignore-case', '-v', '--invert-match', '-w', '--word-regexp',
  '-x', '--line-regexp', '-c', '--count', '-L', '--files-without-match', '-l', '--files-with-matches',
  '-o', '--only-matching', '-q', '--quiet', '--silent', '-s', '--no-messages', '-b', '--byte-offset',
  '-H', '--with-filename', '-h', '--no-filename', '-n', '--line-number', '-T', '--initial-tab',
  '-Z', '--null', '-a', '--text', '-I', '-u', '--unix-byte-offsets',
  '-z', '--null-data', '-U', '--binary', '-y', '--line-buffered', '-p',
];
const recursiveGrepFlags = [...baseGrepFlags, '-r', '--recursive'];
const digits = regex('[0-9]+');
const grepValues = [
  {name: '-A', match: digits}, {name: '--after-context', match: digits},
  {name: '-B', match: digits}, {name: '--before-context', match: digits},
  {name: '-C', match: digits}, {name: '--context', match: digits},
  {name: '-m', match: digits}, {name: '--max-count', match: digits},
  '--label', '--binary-files', '--exclude', '--exclude-dir', '--include',
];
const grepOptionalValues = ['--color', '--colour'];
const anyWord = regex('(?s).*');
const nonOption = regex('(?s)[^-].*');
const fileOperand = regex('(?s)[^-].*|-.+');

export function grepSeparateContext(rules) {
  const readGrep = findEntry(rules, 'read-grep');
  const readPath = structuredClone(readGrep.requirements.targets.all);
  const executable = structuredClone(readGrep.conditions.executable);
  const denied = structuredClone(readGrep.on_unmet);

  // Shield's built-in grep model treats a separate `-C` or `--context` as bare,
  // reading the count as the pattern and the pattern as a file operand. Route
  // separate `-C`/`--context` invocations (including short-flag clusters ending
  // in `C`) to explicit option grammars instead.
  readGrep.conditions.arguments = {
    kind: 'sequence',
    prefix: [],
    rest: {kind: 'each', match: {not: regex('-(?:[EFGPivwxcLloqsbHhnTZaIruzUyp]*C|-context)')}},
  };

  const checked = (id, grammar, {options} = {}) => ({
    id,
    decision: 'allow',
    reason: 'Search standard input or approved files with a separate -C or --context count.',
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: grammar},
    requirements: {
      cwd: {within: {root: 'read'}},
      argument_paths: {
        grammar: structuredClone(grammar),
        ...(options ? {options: structuredClone(options)} : {}),
        operands: {path: structuredClone(readPath), recursive: true},
      },
    },
    on_unmet: structuredClone(denied),
  });

  const posStdin = {
    kind: 'options',
    leading: {flags: baseGrepFlags, values: grepValues, optional_values: grepOptionalValues},
    prefix: [nonOption],
    flags: baseGrepFlags,
    values: grepValues,
    optional_values: grepOptionalValues,
    operands: false,
  };
  const posFiles = {
    kind: 'options',
    leading: {flags: recursiveGrepFlags, values: grepValues, optional_values: grepOptionalValues},
    prefix: [nonOption],
    flags: recursiveGrepFlags,
    values: grepValues,
    optional_values: grepOptionalValues,
    operands: {match: fileOperand, min: 1},
  };
  const explicitValues = [...grepValues, '-e', '--regexp', '-f', '--file'];
  const fileOptions = {'-f': {path: readPath}, '--file': {path: readPath}};
  const explicitStdin = contextOption => ({
    kind: 'options',
    prefix: [],
    flags: baseGrepFlags,
    values: explicitValues,
    optional_values: grepOptionalValues,
    operands: false,
    require_all: [contextOption],
    require_any: ['-e', '--regexp', '-f', '--file'],
  });
  const explicitFiles = contextOption => ({
    kind: 'options',
    prefix: [],
    flags: recursiveGrepFlags,
    values: explicitValues,
    optional_values: grepOptionalValues,
    operands: {match: fileOperand, min: 1},
    require_all: [contextOption],
    require_any: ['-e', '--regexp', '-f', '--file'],
  });
  const separated = {
    kind: 'options',
    prefix: ['--', anyWord],
    flags: [],
    values: [],
    operands: {match: fileOperand, min: 1},
  };

  rules.push(
    {
      id: 'read-grep-context-stdin',
      decision: 'allow',
      reason: 'Search standard input with a separate -C or --context count.',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: posStdin},
    },
    checked('read-grep-context-files', posFiles),
    ...[['c', '-C'], ['long', '--context']].flatMap(([suffix, option]) => {
      const stdinGrammar = explicitStdin(option);
      return [
        {
          id: `read-grep-context-explicit-${suffix}-stdin`,
          decision: 'allow',
          reason: 'Search standard input with explicit patterns and a separate -C or --context count.',
          conditions: {domain: 'argv', executable: structuredClone(executable), arguments: stdinGrammar},
          requirements: {
            cwd: {within: {root: 'read'}},
            argument_paths: {grammar: structuredClone(stdinGrammar), options: structuredClone(fileOptions)},
          },
          on_unmet: structuredClone(denied),
        },
        checked(`read-grep-context-explicit-${suffix}-files`, explicitFiles(option), {options: fileOptions}),
      ];
    }),
    checked('read-grep-context-separated', separated),
    {
      id: 'deny-grep-context',
      decision: 'deny',
      fallback: true,
      reason: 'Refuse unverified grep invocations with a separate -C or --context option.',
      conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'any'}},
      guidance: {message: denied.message, alternatives: denied.alternatives},
    },
  );
}

const vars = count => Array.from({length: count}, (_, index) => `V${index + 1}=1`).join(' ');

export const envCdGrepCases = [
  // #173: nine or more variables with env.
  {name: 'env-nine-vars', ...shell(`env ${vars(9)} ls README.md`), expected: 'allow'},
  {name: 'env-seventeen-vars', ...shell(`env ${vars(17)} ls README.md`), expected: 'allow'},
  {name: 'env-seventeen-vars-flags', ...shell(`env ${vars(17)} ls -la README.md`), expected: 'allow'},
  {name: 'env-seventeen-vars-unknown', ...shell(`env ${vars(17)} acme test`), expected: 'allow'},
  {name: 'env-seventeen-vars-rm', ...shell(`env ${vars(17)} rm -rf /`), expected: 'deny'},
  {name: 'env-seventeen-vars-path', ...shell(`env ${vars(16)} PATH=/tmp/acme acme test`), expected: 'ask'},
  {name: 'env-nine-vars-dump', ...shell(`env ${vars(9)}`), expected: 'ask'},
  {name: 'env-seventeen-vars-dump', ...shell(`env ${vars(17)}`), expected: 'ask'},
  {name: 'env-invalid-var-dump', ...shell('env A=1 123=456'), expected: 'ask'},
  {name: 'env-empty-name-dump', ...shell('env A=1 =val'), expected: 'ask'},
  {name: 'env-after-assign-split', ...shell('env A=1 -S "echo hi"'), expected: 'ask'},

  // #175: grep -C NUM and --context NUM with a separate value.
  ...bothForms([
    ['separate-c-file', 'grep -C 3 Acme README.md', 'allow'],
    ['separate-context-file', 'grep --context 3 Acme README.md', 'allow'],
    ['separate-c-two-files', 'grep -n -C 7 Acme README.md LICENSE', 'allow'],
    ['separate-c-cluster', 'grep -nC 7 Acme README.md', 'allow'],
    ['separate-c-after-pattern', 'grep Acme -C 7 README.md', 'allow'],
    ['separate-c-explicit-e', 'grep -C 7 -e Acme README.md', 'allow'],
    ['separate-c-explicit-f', 'grep -C 7 -f README.md LICENSE', 'allow'],
    ['separate-c-recursive-docs', 'grep -r -C 7 Acme docs', 'allow'],
    ['separate-c-outside', 'grep -C 7 Acme ../outside', 'deny'],
    ['separate-c-protected', 'grep -C 7 Acme .ssh/config', 'deny'],
    ['separate-c-second-outside', 'grep -C 7 Acme README.md ../outside', 'deny'],
    ['separate-c-f-outside', 'grep -C 7 -f ../outside README.md', 'deny'],
    ['separate-c-f-protected', 'grep -C 7 -f .ssh/config README.md', 'deny'],
    ['separate-c-recursive-outside', 'grep -r -C 7 Acme ../outside', 'deny'],
    ['separate-c-recursive-no-file', 'grep -r -C 7 Acme', 'deny'],
    ['separate-c-dereference', 'grep -R -C 7 Acme docs', 'deny'],
    ['separate-c-unknown-option', 'grep --bogus -C 7 Acme README.md', 'deny'],
    ['separate-c-exclude-from', 'grep -C 7 --exclude-from=/etc/passwd Acme README.md', 'deny'],
    ['bare-c-non-digit', 'grep -C Acme README.md', 'deny'],
    ['bare-context-non-digit', 'grep --context Acme README.md', 'deny'],
    ['separated-literal-c', 'grep -- -C README.md', 'allow'],
    ['separated-literal-c-outside', 'grep -- -C ../outside', 'deny'],
  ]).map(([name, request, expected]) => ({name: `grep-${name}`, ...request, expected})),
  {name: 'grep-separate-c-piped', ...shell('echo error | grep -C 7 error'), expected: 'allow'},
  {name: 'grep-separate-context-piped', ...shell('echo error | grep --context 7 error'), expected: 'allow'},
  {name: 'grep-separate-c-cluster-piped', ...shell('echo error | grep -nC 7 error'), expected: 'allow'},
  {name: 'grep-separate-c-e-piped', ...shell('echo error | grep -C 7 -e error'), expected: 'allow'},
  {name: 'grep-separate-c-f-piped', ...shell('echo error | grep -C 7 -f README.md'), expected: 'allow'},
  {name: 'grep-separate-c-f-piped-outside', ...shell('echo error | grep -C 7 -f ../outside'), expected: 'deny'},
  {name: 'grep-separate-c-e-dash-pattern', ...shell('echo -error | grep -C 7 -e -error'), expected: 'allow'},
];

export const envCdGrepGuide = `## Passing many variables with env

\`env NAME=VALUE ... COMMAND\` now works with any number of assignments, not
just up to eight. Shield still decides the launched command and checks
variables that choose code, such as \`PATH\` or \`HOME\`. Running \`env\` with
assignments and no command still asks because it prints the environment.

## Searching with grep -C NUM

\`grep -C NUM PATTERN\` and \`grep --context NUM PATTERN\` now work with a
separate count, both on piped input and on files in approved read folders,
alongside \`-CNUM\` and \`--context=NUM\`. File operands and \`-f\` pattern files
are checked against the approved read folders, and protected files, \`-R\`,
unlisted options and a bare \`-C\` or \`--context\` without a number stay denied.

## Changing directory into read-only folders

\`cd\` stays limited to approved writable folders because later commands in the
same shell run from the resulting directory. When \`cd\` asks for a read-only
folder, the prompt now suggests staying in the project and passing absolute
paths directly to read commands such as \`rg\` or \`cat\`.
`;
