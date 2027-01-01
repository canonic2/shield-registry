// Baseline 0.21.33 core file and text-tool fixes (issues #209, #203, #213, #204):
// - #209: Scope `read-grep-context-*` and `deny-grep-context` strictly to
//   separate `-C`/`--context` forms so recursive `grep` without `-C`/`--context`,
//   attached `-C3`/`--context=3` over `.`, and unverified non-`-C` wildcards are
//   no longer denied.
// - #203: Add explicit-arity rules `copy-cp-options-3`..`copy-cp-options-16`
//   checking source operands `0..k-2` against approved read roots and destination
//   operand `k-1` against approved write roots, and raise `copy-cp-options-many`
//   to `min: 17` so multi-source `cp -R` from read-only roots into write folders
//   is allowed without specificity ties.
// - #213: Allow `>>` inside awk `/regex/` and `"string"` literals and allow
//   regexes after safe awk delimiters (`}`, `,`, `(`, `&&`, `||`, `!`, `;`, `\n`)
//   in `read-awk-expressions`, while rejecting `>>` and output redirection
//   outside strings/regexes.
// - #204: Support `,`, `@` and `:` delimiters in `s`/`y` substitutions across
//   read, stdin, edit, backup and block `sed` rules (and `,` in `write-sed`),
//   keeping preconditions in sync and preserving BSD/GNU bracket safety.
import {findEntry} from '../shared/action-settings.mjs';
import {bothForms, regex, shell} from '../shared/allow-by-default.mjs';

const copyMultiSourceMax = 16;
export const addedCopyRuleIds = Array.from(
  {length: copyMultiSourceMax - 2},
  (_, index) => `copy-cp-options-${index + 3}`,
);
export const addedGrepRuleIds = [
  'read-grep-context-long-files',
  'deny-grep-context-leading',
];
export const nowAsked = ['grep-wildcard-outside'];

const changedGrepRuleIds = [
  'read-grep-context-stdin',
  'read-grep-context-files',
  'read-grep-context-explicit-c-stdin',
  'read-grep-context-explicit-long-stdin',
  'read-grep-context-explicit-c-files',
  'read-grep-context-explicit-long-files',
  'read-grep-context-separated',
  'deny-grep-context',
];

const changedCopyRuleIds = ['copy-cp-options-many'];
const changedAwkRuleIds = ['read-awk-expressions'];

const sedTextRuleIds = [
  'stdin-sed-read',
  'stdin-sed-read-expressions',
  'read-sed-blocks',
  'read-sed-expressions-blocks',
  'edit-sed-blocks',
  'edit-sed-expressions-blocks',
];
const sedReadRuleIds = ['read-sed', 'read-sed-expressions'];
const sedEditRuleIds = [
  'edit-sed',
  'edit-sed-gnu',
  'edit-sed-expressions',
  'edit-sed-backup',
  'edit-sed-backup-expressions',
];
const sedWriteRuleIds = ['write-sed'];

const changedSedRuleIds = [
  ...sedTextRuleIds,
  ...sedReadRuleIds,
  ...sedEditRuleIds,
  ...sedWriteRuleIds,
];
export const changedPreconditionIds = [
  'edit-sed-backup-attached',
  'edit-sed-backup-expressions-attached',
];
export const changedRuleIds = [
  ...changedGrepRuleIds,
  ...changedCopyRuleIds,
  ...changedAwkRuleIds,
  ...changedSedRuleIds,
];

// Matches the exact token shape excluded from `read-grep`: separate `-C`,
// short-flag clusters ending in `C`, or separate `--context`.
const separateContextToken = regex('-(?:[EFGPivwxcLloqsbHhnTZaIruzUyp]*C|-context)');

function disableAttached(grammar, key) {
  grammar[key] = false;
  if (grammar.leading) grammar.leading[key] = false;
}

function fixGrepContext(rules) {
  const stdin = findEntry(rules, 'read-grep-context-stdin');
  stdin.conditions.arguments.require_any = ['-C', '--context'];

  const files = findEntry(rules, 'read-grep-context-files');
  const longFiles = structuredClone(files);
  longFiles.id = 'read-grep-context-long-files';

  // Split separate `-C` (`short_attached: false`) from separate `--context`
  // (`long_equals: false`) so attached `-C3` / `--context=3` recursive
  // searches over `.` stay exclusively on `read-grep` without losing
  // `--include=*.yml` alongside `-C NUM`.
  for (const grammar of [files.conditions.arguments, files.requirements.argument_paths.grammar]) {
    grammar.require_any = ['-C'];
    disableAttached(grammar, 'short_attached');
  }
  for (const grammar of [longFiles.conditions.arguments, longFiles.requirements.argument_paths.grammar]) {
    grammar.require_any = ['--context'];
    disableAttached(grammar, 'long_equals');
  }
  rules.push(longFiles);

  for (const [id, key] of [
    ['read-grep-context-explicit-c-stdin', 'short_attached'],
    ['read-grep-context-explicit-long-stdin', 'long_equals'],
    ['read-grep-context-explicit-c-files', 'short_attached'],
    ['read-grep-context-explicit-long-files', 'long_equals'],
  ]) {
    const rule = findEntry(rules, id);
    disableAttached(rule.conditions.arguments, key);
    disableAttached(rule.requirements.argument_paths.grammar, key);
  }

  const separated = findEntry(rules, 'read-grep-context-separated');
  separated.conditions.arguments.prefix = ['--', separateContextToken];
  separated.requirements.argument_paths.grammar.prefix = ['--', separateContextToken];

  const deny = findEntry(rules, 'deny-grep-context');
  // Rank-1 `prefix` rule denies leading separate `-C`/`--context` forms that
  // miss every rank-2 `read-grep-context-*` rule (including unverified
  // wildcards starting with `-C`), while yielding automatically to rank-2
  // context rules and never matching `-- -C`.
  const denyLeading = structuredClone(deny);
  denyLeading.id = 'deny-grep-context-leading';
  denyLeading.conditions.arguments = {
    kind: 'prefix',
    values: [separateContextToken],
  };
  rules.push(denyLeading);

  // Rank-3 `risk_tokens` rule denies non-leading separate `-C`/`--context`
  // forms that fail all seven option-based context grammars, while skipping
  // `grep -- ...` (handled by `read-grep-context-separated`) and never
  // matching invocations without `-C`/`--context`.
  deny.conditions.arguments = {
    kind: 'risk_tokens',
    prefix: [{not: '--'}],
    any_of: [separateContextToken],
    except_options: [
      'read-grep-context-stdin',
      'read-grep-context-files',
      'read-grep-context-long-files',
      'read-grep-context-explicit-c-stdin',
      'read-grep-context-explicit-long-stdin',
      'read-grep-context-explicit-c-files',
      'read-grep-context-explicit-long-files',
    ].map(id => structuredClone(findEntry(rules, id).conditions.arguments)),
  };
}

function fixCopyMultiSource(rules) {
  const twoOperands = findEntry(rules, 'copy-cp-options');
  const many = findEntry(rules, 'copy-cp-options-many');
  const copyGrammars = rule => [
    rule.conditions.arguments,
    rule.conditions.argument_paths.grammar,
    rule.requirements.argument_paths.grammar,
  ];

  for (const grammar of copyGrammars(many)) grammar.operands.min = copyMultiSourceMax + 1;

  for (let count = 3; count <= copyMultiSourceMax; count += 1) {
    const rule = structuredClone(twoOperands);
    rule.id = `copy-cp-options-${count}`;
    for (const grammar of copyGrammars(rule)) {
      grammar.operands.min = count;
      grammar.operands.max = count;
    }
    rule.conditions.argument_paths.operand_indices = Array.from({length: count - 1}, (_, index) => index);
    rule.requirements.argument_paths.operand_indices = [count - 1];
    rules.push(rule);
  }
}

// Allow `>>` inside `/regex/` and `"string"` literals and allow regex literals
// after safe awk delimiters (`}`, `{`, `,`, `;`, `!`, `~`, `&&`, `||`, `(`,
// start of input, or `\n` at top-level pattern position) while forbidding `>>`
// and output redirection outside strings and regexes.
function awkExpressionsWithConflictMarkers() {
  const quoted = String.raw`"(?:[^"\\\r\n@]|\\[^\r\n@])*"`;
  const pattern = String.raw`/(?:[^/\\\r\n\[]|\\[^\r\n]|\[[^/\\\r\n\[\]]+\])+/`;
  const regexLead = String.raw`(?:~|&&|\|\||,|;|!)[ \t]*!?[ \t]*${pattern}`;
  const token = String.raw`(?:[^"\\/#(){}|>@\r]|${quoted}|\|\||${regexLead})`;
  const inner = String.raw`\((?:[ \t]*!?[ \t]*${pattern})?(?:>?${token})*\)`;
  const group = String.raw`\((?:[ \t]*!?[ \t]*${pattern})?(?:>?(?:${token}|${inner}))*\)`;
  const test = String.raw`(?:\s*!?[ \t]*${pattern})?(?:>?(?:${token}|${group}|\n[ \t]*!?[ \t]*${pattern}))*`;
  const action = String.raw`\{(?:${token}|>=|${group}|[{}](?:[ \t\n;]*!?[ \t]*${pattern})?)*`;
  const expression = `${test}(?:${action})?`;
  if (expression.length > 4096) throw Error(`Awk pattern exceeds Shield's limit: ${expression.length}`);
  return regex(expression);
}

function fixAwkExpressions(rules) {
  const rule = findEntry(rules, 'read-awk-expressions');
  rule.conditions.arguments.prefix = [awkExpressionsWithConflictMarkers()];
  rule.conditions.argument_paths.grammar.prefix = [
    {not: regex(String.raw`(?s)-.*|[^{]*\bprintf?\b.*|.*(?:system|getline|ARGV|ENVIRON).*`)},
  ];
}

// Build sed script regexes supporting additional delimiters. When `:` is the
// delimiter, omit POSIX `[:class:]` inside brackets so BSD and GNU sed cannot
// disagree about whether `:` terminates the substitution pattern.
function sedScriptsFor(delimiters) {
  const inside = (d, not = '') => String.raw`[^${not}\[\]${d}\\\n]|\\[^\n]`
    + (d === ':' ? '' : String.raw`|\[:[a-z]+:\]`)
    + String.raw`|\[[^.:=\[\]${d}\\\n]`;
  const brackets = d => String.raw`\[\^?(?:\[|(?:\]|${inside(d, '\\^')})(?:${inside(d)})*\[?)\]`;
  const pattern = d => String.raw`(?:[^\[${d}\\\n]|\\[^\n]|${brackets(d)})*`;
  const text = d => String.raw`(?:[^${d}\\\n]|\\[^\n])*`;
  const escape = d => (d === '|' ? String.raw`\|` : d);
  const each = form => delimiters.map(d => form(escape(d), d)).join('|');

  const item = `(?:[0-9]+|\\$|/${pattern('/')}/[IM]*)`;
  const address = String.raw`(?:${item}[ \t]*(?:,[ \t]*${item}[ \t]*)?!?[ \t]*)?`;
  const substitution = replacement => `(?:${each((d, raw) => `s${d}${pattern(raw)}${d}${replacement(raw)}${d}`)})[0-9gpiImM]*`;
  const substitute = substitution(text);
  const translate = `(?:${each((d, raw) => `y${d}${text(raw)}${d}${text(raw)}${d}`)})`;
  const gap = String.raw`[ \t\n;]*`;
  const end = String.raw`(?:[;\n]${gap}|$)`;
  const blank = String.raw`[ \t]*`;
  const file = String.raw`[ \t]*[^ \t\n][^\n]*`;

  const multilineReplace = substitution(d => String.raw`(?:[^${d}\\\n]|\\(?s:.))*`);
  const textCommand = String.raw`[aic]\\[ \t]*\n(?:[^\\\n]|\\(?s:.))*`;
  const sedTextScript = String.raw`${gap}(?:${address}\{${gap}|\}${gap}|${
    address}(?:[=dDgGhHlnNpPqQx]|${multilineReplace}|${translate})${blank}(?:[;\n}]${gap}|$)|${
    address}${textCommand}(?:\n${gap}|$))+`;
  const readUnit = `${address}(?:(?:[pd]|${substitute}|${translate})${blank}|[rR]${file})${end}`;
  const editUnit = `${address}(?:(?:[pd]|${translate})${blank}|${substitute}(?:w${file}|${blank})|[rRwW]${file})${end}`;
  const writeUnit = `${address}(?:[wW]|${substitute}w)${file}${end}`;
  const readScript = `${gap}(?:${readUnit})+`;
  const editScript = `${gap}(?:${editUnit})+`;
  const writeScript = `${gap}(?:${editUnit})*${writeUnit}(?:${editUnit})*`;
  return {sedTextScript, readScript, editScript, writeScript};
}

function setSedScript(rule, script) {
  if (script.length > 4096) throw Error(`Sed pattern exceeds Shield's limit: ${script.length}`);
  const args = rule.conditions.arguments;
  if (args.prefix.length) args.prefix = [regex(script)];
  else args.values.find(({name}) => name === '-e').match = regex(script);
  if (rule.requirements?.argument_paths) {
    rule.requirements.argument_paths.grammar = structuredClone(args);
  }
}

function fixSedDelimiters(pack) {
  const extended = sedScriptsFor(['/', '|', '#', ',', '@', ':']);
  const writeOnly = sedScriptsFor(['/', '|', '#', ',']);
  for (const id of sedTextRuleIds) setSedScript(findEntry(pack.rules, id), extended.sedTextScript);
  for (const id of sedReadRuleIds) setSedScript(findEntry(pack.rules, id), extended.readScript);
  for (const id of sedEditRuleIds) setSedScript(findEntry(pack.rules, id), extended.editScript);
  for (const id of sedWriteRuleIds) setSedScript(findEntry(pack.rules, id), writeOnly.writeScript);

  for (const id of ['edit-sed-backup', 'edit-sed-backup-expressions']) {
    const rule = findEntry(pack.rules, id);
    const gate = findEntry(pack.preconditions, `${id}-attached`);
    gate.conditions = structuredClone(rule.conditions);
  }
}

export function applyFileAndTextFixes(pack) {
  fixGrepContext(pack.rules);
  fixCopyMultiSource(pack.rules);
  fixAwkExpressions(pack.rules);
  fixSedDelimiters(pack);
}

const paired = rows => rows.flatMap(([name, argv, source, expected]) => [
  {name, argv, expected},
  {name: `${name}-shell`, ...shell(source), expected},
]);

export const fileAndTextCases = [
  // #209: recursive grep without -C/--context, attached -C3/--context=3 over `.`,
  // separated `--` without `-C`, and unverified non-`-C` wildcards.
  ...bothForms([
    ['recursive-dot', 'grep -rn needle .', 'allow'],
    ['recursive-dot-include', 'grep -rn --include=*.yml -l term . --exclude-dir=.git', 'allow'],
    ['recursive-attached-c-dot', 'grep -r -C3 needle .', 'allow'],
    ['recursive-attached-long-context-dot', 'grep -r --context=3 needle .', 'allow'],
    ['recursive-attached-c-explicit-e-dot', 'grep -r -C3 -e needle .', 'allow'],
    ['recursive-attached-long-context-explicit-e-dot', 'grep -r --context=3 -e needle .', 'allow'],
    ['separated-non-context-dot', 'grep -- needle .', 'allow'],
    ['separated-long-context-file', 'grep -- --context README.md', 'allow'],
    ['separated-long-context-outside', 'grep -- --context ../outside', 'deny'],
    ['recursive-outside', 'grep -rn needle ../outside', 'deny'],
    ['separate-c-still-allowed', 'grep -C 3 needle README.md', 'allow'],
    ['separate-c-include-still-allowed', 'grep -r -C 3 --include=*.md needle docs', 'allow'],
    ['separate-c-outside-still-denied', 'grep -C 3 needle ../outside', 'deny'],
    ['separate-c-bare-still-denied', 'grep -C needle README.md', 'deny'],
    ['separate-c-nonleading-bare-still-denied', 'grep -n -C needle README.md', 'deny'],
    ['separate-c-dereference-still-denied', 'grep -R -C 3 needle docs', 'deny'],
  ]).map(([name, request, expected]) => ({name: `grep-fix-${name}`, ...request, expected})),
  {name: 'grep-fix-unverified-wildcard-asks', ...shell("mkdir -p logs && grep -iE 'digest' logs/*.log"), expected: 'ask'},
  {name: 'grep-fix-unverified-wildcard-with-leading-c-denies', ...shell("mkdir -p logs && grep -C 3 'digest' logs/*.log"), expected: 'deny'},
  {name: 'grep-fix-unverified-wildcard-with-nonleading-c-denies', ...shell("mkdir -p logs && grep -n -C 3 'digest' logs/*.log"), expected: 'deny'},

  // #203: multi-source cp -R (project sources here; read-only root cases run in
  // the Shield hook integration test with a real read-only root).
  ...bothForms([
    ['three-operands', 'cp -R docs src build/acme', 'allow'],
    ['four-operands', 'cp -Rp docs src tests build/acme', 'allow'],
    ['recursive-long-three', 'cp --recursive docs src build/acme', 'allow'],
    ['three-dest-outside', 'cp -R docs src /outside/acme', 'ask'],
    ['three-source-outside', 'cp -R docs /outside/src build/acme', 'ask'],
    ['three-dest-git', 'cp -R docs src .git/hooks', 'ask'],
    ['three-dest-shield', 'cp -R docs src .shield/review', 'ask'],
    ['three-dest-env', 'cp -R docs src .env', 'ask'],
    ['three-dest-claude', 'cp -R docs src .claude', 'ask'],
    ['three-dest-root', 'cp -R docs src .', 'ask'],
    ['three-source-ssh', 'cp -R docs .ssh build/acme', 'ask'],
    ['three-follow-links', 'cp -RL docs src build/acme', 'ask'],
    ['three-follow-named-links', 'cp -RH docs src build/acme', 'ask'],
  ]).map(([name, request, expected]) => ({name: `copy-fix-${name}`, ...request, expected})),

  // #213: awk patterns and strings containing `>>` (such as git conflict markers).
  ...paired([
    ['awk-append-regex-two', ['awk', '/>>/{print}', 'README.md'], "awk '/>>/{print}' README.md", 'allow'],
    ['awk-append-regex-conflict', ['awk', '/>>>>>>>/{print}', 'README.md'], "awk '/>>>>>>>/{print}' README.md", 'allow'],
    [
      'awk-append-regex-conflict-hunk',
      ['awk', '/<<<<<<< mine/{p=1} p{print FNR": "$0} />>>>>>> theirs/{p=0;print "--"}', 'README.md'],
      `awk '/<<<<<<< mine/{p=1} p{print FNR": "$0} />>>>>>> theirs/{p=0;print "--"}' README.md`,
      'allow',
    ],
    [
      'awk-append-regex-conflict-range',
      ['awk', '/<<<<<<< mine/,/>>>>>>> theirs/{print}', 'README.md'],
      "awk '/<<<<<<< mine/,/>>>>>>> theirs/{print}' README.md",
      'allow',
    ],
    ['awk-append-string-two', ['awk', '{print ">>"}', 'README.md'], `awk '{print ">>"}' README.md`, 'allow'],
    ['awk-append-string-three', ['awk', '{print ">>>"}', 'README.md'], `awk '{print ">>>"}' README.md`, 'allow'],
    ['awk-append-gsub-regex', ['awk', '{gsub(/>>/, "")} 1', 'README.md'], `awk '{gsub(/>>/, "")} 1' README.md`, 'allow'],
    ['awk-append-and-regex', ['awk', 'NR>1 && />>>>>>>/ {print}', 'README.md'], "awk 'NR>1 && />>>>>>>/ {print}' README.md", 'allow'],
    ['awk-append-real-redirect', ['awk', '{print $0 >> "out.txt"}', 'README.md'], `awk '{print $0 >> "out.txt"}' README.md`, 'ask'],
    ['awk-append-regex-then-redirect', ['awk', '/>>>>>>>/ {print $0 >> "out.txt"}', 'README.md'], `awk '/>>>>>>>/ {print $0 >> "out.txt"}' README.md`, 'ask'],
    [
      'awk-append-second-rule-redirect',
      ['awk', '/<<<<<<< mine/{p=1} />>>>>>> theirs/{print $0 >> "out.txt"}', 'README.md'],
      `awk '/<<<<<<< mine/{p=1} />>>>>>> theirs/{print $0 >> "out.txt"}' README.md`,
      'ask',
    ],
    ['awk-append-nested-block-write', ['awk', '{if (1) {x=1} print $0 > "out.txt"}', 'README.md'], `awk '{if (1) {x=1} print $0 > "out.txt"}' README.md`, 'ask'],
    ['awk-append-nested-block-append', ['awk', '{if (1) {x=1} print $0 >> "out.txt"}', 'README.md'], `awk '{if (1) {x=1} print $0 >> "out.txt"}' README.md`, 'ask'],
    ['awk-append-parens-redirect', ['awk', '{print ($0 >> "out.txt")}', 'README.md'], `awk '{print ($0 >> "out.txt")}' README.md`, 'ask'],
    ['awk-append-test-redirect', ['awk', 'a >> "out.txt"', 'README.md'], `awk 'a >> "out.txt"' README.md`, 'ask'],
    ['awk-append-escaped-quote-breakout', ['awk', '{print ">>\\\\"} >> "out.txt"', 'README.md'], `awk '{print ">>\\\\"} >> "out.txt"' README.md`, 'ask'],
    ['awk-append-escaped-slash-breakout', ['awk', '/>>\\\\/; {print $0 >> "out.txt"}', 'README.md'], `awk '/>>\\\\/; {print $0 >> "out.txt"}' README.md`, 'ask'],
    ['awk-append-division-redirect', ['awk', '{print n / 2 >> "out.txt" / x}', 'README.md'], `awk '{print n / 2 >> "out.txt" / x}' README.md`, 'ask'],
    ['awk-append-outside-file', ['awk', '/>>>>>>>/{print}', '../outside'], "awk '/>>>>>>>/{print}' ../outside", 'ask'],
    ['awk-append-protected-file', ['awk', '/>>>>>>>/{print}', '.ssh/config'], "awk '/>>>>>>>/{print}' .ssh/config", 'ask'],
  ]),
  {name: 'awk-append-regex-piped', ...shell("cat README.md | awk '/>>>>>>>/{print}'"), expected: 'allow'},
  {name: 'awk-append-string-piped', ...shell(`cat README.md | awk '{print ">>>"}'`), expected: 'allow'},
  {name: 'awk-append-real-redirect-piped', ...shell(`cat README.md | awk '{print $0 >> "out.txt"}'`), expected: 'ask'},

  // #204: sed substitutions with `,`, `@` and `:` delimiters.
  ...paired([
    ['sed-comma-read', ['sed', 's,src/,,g', 'README.md'], "sed 's,src/,,g' README.md", 'allow'],
    ['sed-comma-expr', ['sed', '-e', 's,src/,,g', 'README.md'], "sed -e 's,src/,,g' README.md", 'allow'],
    ['sed-comma-address-range', ['sed', '-n', '1,10s,src/,,gp', 'README.md'], "sed -n '1,10s,src/,,gp' README.md", 'allow'],
    ['sed-comma-translate', ['sed', 'y,abc,def,', 'README.md'], "sed 'y,abc,def,' README.md", 'allow'],
    ['sed-at-read', ['sed', 's@src/@@g', 'README.md'], "sed 's@src/@@g' README.md", 'allow'],
    ['sed-colon-read', ['sed', 's:src/::g', 'README.md'], "sed 's:src/::g' README.md", 'allow'],
    ['sed-at-translate', ['sed', 'y@abc@def@', 'README.md'], "sed 'y@abc@def@' README.md", 'allow'],
    ['sed-colon-translate', ['sed', 'y:abc:def:', 'README.md'], "sed 'y:abc:def:' README.md", 'allow'],
    ['sed-comma-edit-bsd', ['sed', '-i', '', 's,old,new,g', 'README.md'], "sed -i '' 's,old,new,g' README.md", 'allow'],
    ['sed-comma-edit-long', ['sed', '--in-place', 's,old,new,g', 'README.md'], "sed --in-place 's,old,new,g' README.md", 'allow'],
    ['sed-comma-edit-backup', ['sed', '-i.bak', 's,old,new,g', 'README.md'], "sed -i.bak 's,old,new,g' README.md", 'allow'],
    ['sed-comma-edit-block', ['sed', '-i', '', '/acme/{n;s,1.0.0,1.0.1,;}', 'README.md'], "sed -i '' '/acme/{n;s,1.0.0,1.0.1,;}' README.md", 'allow'],
    ['sed-comma-write-approved', ['sed', '-n', 's,a,b,w build/out', 'README.md'], "sed -n 's,a,b,w build/out' README.md", 'allow'],
    ['sed-comma-execute-flag', ['sed', 's,a,b,e', 'README.md'], "sed 's,a,b,e' README.md", 'ask'],
    ['sed-at-execute-flag', ['sed', 's@a@b@e', 'README.md'], "sed 's@a@b@e' README.md", 'ask'],
    ['sed-colon-execute-flag', ['sed', 's:a:b:e', 'README.md'], "sed 's:a:b:e' README.md", 'ask'],
    ['sed-comma-write-outside', ['sed', '-n', 's,a,b,w /outside/out', 'README.md'], "sed -n 's,a,b,w /outside/out' README.md", 'deny'],
    ['sed-comma-write-git', ['sed', '-n', 's,a,b,w .git/config', 'README.md'], "sed -n 's,a,b,w .git/config' README.md", 'deny'],
    ['sed-comma-read-outside', ['sed', 's,src/,,g', '../outside'], "sed 's,src/,,g' ../outside", 'deny'],
    ['sed-comma-read-ssh', ['sed', 's,src/,,g', '.ssh/config'], "sed 's,src/,,g' .ssh/config", 'deny'],
    ['sed-comma-read-aws', ['sed', 's,src/,,g', '.aws/credentials'], "sed 's,src/,,g' .aws/credentials", 'deny'],
    ['sed-colon-class-hidden-write', ['sed', '-n', 's:[[:alpha:]]:;s:w /outside/acme:g:', 'README.md'], "sed -n 's:[[:alpha:]]:;s:w /outside/acme:g:' README.md", 'ask'],
    ['sed-backslash-delimiter', ['sed', 's\\a\\b\\g', 'README.md'], "sed 's\\a\\b\\g' README.md", 'ask'],
    ['sed-semicolon-delimiter', ['sed', 's;a;b;g', 'README.md'], "sed 's;a;b;g' README.md", 'ask'],
    ['sed-brace-delimiter', ['sed', 's{a{b{g', 'README.md'], "sed 's{a{b{g' README.md", 'ask'],
    ['sed-alpha-delimiter', ['sed', 'saabg', 'README.md'], "sed 'saabg' README.md", 'ask'],
    ['sed-space-delimiter', ['sed', 's a b g', 'README.md'], "sed 's a b g' README.md", 'ask'],
    ['sed-comma-unattached-backup', ['sed', '-i', '.bak', 's,one,two,', 'README.md'], "sed -i .bak 's,one,two,' README.md", 'ask'],
    ['sed-comma-unattached-backup-expr', ['sed', '-i', '.bak', '-e', 's,one,two,', 'README.md'], "sed -i .bak -e 's,one,two,' README.md", 'ask'],
  ]),
  // Direct argv checks matching `sed-scripts.mjs` (`bracketRows`): Shield 0.98.0's
  // shell `sed_replacement` parser does not track brackets and projects these to
  // `file-read` in shell mode; pack rules keep rejecting them on argv.
  {name: 'sed-comma-bracket-hidden-write', argv: ['sed', '-n', 's,[,],;s,w /outside/acme,g,', 'README.md'], expected: 'ask'},
  {name: 'sed-at-bracket-hidden-write', argv: ['sed', '-n', 's@[@]@;s@w /outside/acme@g@', 'README.md'], expected: 'ask'},
  {name: 'sed-colon-bracket-hidden-write', argv: ['sed', '-n', 's:[:]:;s:w /outside/acme:g:', 'README.md'], expected: 'ask'},
  {name: 'sed-comma-stdin-piped', ...shell("rg -n 'pub ' README.md | sed 's,src/,,g' | head -10"), expected: 'allow'},
  {name: 'sed-comma-stdin-expr-piped', ...shell("cat README.md | sed -e 's,src/,,g'"), expected: 'allow'},
  {name: 'sed-at-stdin-piped', ...shell("cat README.md | sed 's@src/@@g'"), expected: 'allow'},
  {name: 'sed-colon-stdin-piped', ...shell("cat README.md | sed 's:src/::g'"), expected: 'allow'},
  {name: 'sed-comma-stdin-execute-piped', ...shell("cat README.md | sed 's,a,b,e'"), expected: 'ask'},
];

export const fileAndTextGuide = `## Recursive \`grep\` and separate \`-C\`/\`--context\` scoping

\`read-grep-context-stdin\`, \`read-grep-context-files\`, \`read-grep-context-long-files\`,
\`read-grep-context-separated\`, \`deny-grep-context\` and \`deny-grep-context-leading\`
now match only invocations that actually pass a separate \`-C\` or \`--context\`
option (disallowing attached \`-C3\`/\`--context=3\` on those rules so attached
recursive searches over \`.\` stay decided by \`read-grep\`). Recursive searches
such as \`grep -rn "needle" .\` are allowed by \`read-grep\`, and unverified
non-\`-C\` wildcards such as \`mkdir -p logs && grep -iE 'digest' logs/*.log\`
(and \`grep -n Acme ../*.md\`) fall through to \`shared-review-rg\` (\`ask\`) instead
of being hard-denied.

## Multi-source \`cp -R\` from approved read-only roots

\`cp -R\` (and other reviewed \`cp\` flags) with 2 to 15 sources from approved
\`access_paths.read\` roots into a final destination in approved \`access_paths.write\`
folders is now allowed via \`copy-cp-options-3\`..\`copy-cp-options-16\`, checking
every source operand against read roots and the final operand against write
roots (excluding \`.git\`, \`.shield\`, \`.env\`, \`.mcp.json\`, \`.codex\`,
\`.claude\` and protected credential folders). Copies with 17–256 operands
continue to use \`copy-cp-options-many\`, and symlink-following flags (\`-L\`,
\`-H\`), \`-t\`, \`--parents\`, outside paths and protected targets continue to ask.

## \`awk\` patterns and strings containing \`>>\`

\`read-awk-expressions\` now allows \`>>\` inside \`/regex/\` and \`"string"\`
literals (such as \`awk '/>>>>>>>/{print}'\`, multi-rule conflict-marker filters,
and \`awk '{print ">>>"}'\`) while continuing to ask on actual \`>\` or \`>>\`
output redirections outside strings and regexes.

## \`sed\` substitutions with \`,\`, \`@\` and \`:\` delimiters

\`s\` and \`y\` commands in read, stdin, in-place edit, backup and block \`sed\`
rules now accept \`,\`, \`@\` and \`:\` delimiters alongside \`/\`, \`|\` and \`#\`
(and \`write-sed\` accepts \`,\`), such as \`sed 's,src/,,g'\`. The GNU \`e\`
command/flag, outside or protected targets, ambiguous delimiters (\`\\\`, \`;\`,
\`{\`, \`}\`, alphanumerics, whitespace), delimiters inside brackets (including
\`[:class:]\` under \`:\`) and unattached \`-i .bak\` suffixes continue to ask or
be denied.
`;
