// Read sed scripts as sed does, and allow `{…}` blocks and commands without
// arguments, such as `n`, for issue #117.
//
// Shield 0.93.0 doesn't model block scripts, so its file targets can't decide
// them. The `-blocks` rules accept only commands that can't name a file or run
// a program, and check the files on the command line themselves.
import {regex, shell} from '../shared/allow-by-default.mjs';
import {findEntry} from '../shared/action-settings.mjs';

// macOS sed reads a delimiter inside brackets as text, and GNU sed as the end
// of the pattern, so one script can name different files on each. Brackets that
// hold the delimiter don't match, which leaves scripts both read the same way.
const inside = (d, not = '') => String.raw`[^${not}\[\]${d}\\\n]|\\[^\n]|\[:[a-z]+:\]|\[[^.:=\[\]${d}\\\n]`;
// A `]` right after the opening bracket is text, as is a lone `[`.
const brackets = d => String.raw`\[\^?(?:\[|(?:\]|${inside(d, '\\^')})(?:${inside(d)})*\[?)\]`;
const pattern = d => String.raw`(?:[^\[${d}\\\n]|\\[^\n]|${brackets(d)})*`;
const text = d => String.raw`(?:[^${d}\\\n]|\\[^\n])*`;
const each = form => ['/', '|', '#'].map(d => form(d === '|' ? String.raw`\|` : d, d)).join('|');

const item = `(?:[0-9]+|\\$|/${pattern('/')}/[IM]*)`;
const address = String.raw`(?:${item}[ \t]*(?:,[ \t]*${item}[ \t]*)?!?[ \t]*)?`;
const substitution = replacement => `(?:${each((d, raw) => `s${d}${pattern(raw)}${d}${replacement(raw)}${d}`)})[0-9gpiImM]*`;
const substitute = substitution(text);
const translate = `(?:${each((d, raw) => `y${d}${text(raw)}${d}${text(raw)}${d}`)})`;
const gap = String.raw`[ \t\n;]*`;
const end = String.raw`(?:[;\n]${gap}|$)`;
const blank = String.raw`[ \t]*`;
const file = String.raw`[ \t]*[^ \t\n][^\n]*`;

/** Scripts that name no file. Blocks may open in one `-e` and close in another; sed rejects unbalanced ones. */
const plain = replace => String.raw`${gap}(?:${address}\{${gap}|\}${gap}|${
  address}(?:[=dDgGhHlnNpPqQx]|${replace}|${translate})${blank}(?:[;\n}]${gap}|$))+`;
export const plainScript = plain(substitute);
// #167. Only the replacement can consume an escaped line break. Each
// backslash takes exactly one character, so a pair cannot hide a newline.
const multilineReplace = substitution(d => String.raw`(?:[^${d}\\\n]|\\(?s:.))*`);
export const multilineScript = plain(multilineReplace);
// #186. Allow a\, i\ and c\ followed by literal lines up to the first
// unescaped newline; anything after that newline is checked as a new command.
const textCommand = String.raw`[aic]\\[ \t]*\n(?:[^\\\n]|\\(?s:.))*`;
export const sedTextScript = String.raw`${gap}(?:${address}\{${gap}|\}${gap}|${
  address}(?:[=dDgGhHlnNpPqQx]|${multilineReplace}|${translate})${blank}(?:[;\n}]${gap}|$)|${
  address}${textCommand}(?:\n${gap}|$))+`;
// Scripts whose named files Shield models. These have no blocks.
const readUnit = `${address}(?:(?:[pd]|${substitute}|${translate})${blank}|[rR]${file})${end}`;
const editUnit = `${address}(?:(?:[pd]|${translate})${blank}|${substitute}(?:w${file}|${blank})|[rRwW]${file})${end}`;
const writeUnit = `${address}(?:[wW]|${substitute}w)${file}${end}`;
export const readScript = `${gap}(?:${readUnit})+`;
export const editScript = `${gap}(?:${editUnit})+`;
export const writeScript = `${gap}(?:${editUnit})*${writeUnit}(?:${editUnit})*`;

const scripts = {'stdin-sed-read': plainScript, 'read-sed': readScript, 'edit-sed': editScript, 'edit-sed-gnu': editScript,
  'write-sed': writeScript, 'stdin-sed-read-expressions': plainScript, 'read-sed-expressions': readScript, 'edit-sed-expressions': editScript};
const review = 'review-sed';
export const changedSedRules = [review, ...Object.keys(scripts)];
// Not `edit-sed-gnu`: macOS reads `sed -i WORD FILE` as a backup suffix and
// runs FILE's name as the script, so a file called `w.git/config` writes one.
const withBlocks = ['read-sed', 'edit-sed', 'read-sed-expressions', 'edit-sed-expressions'];
export const addedSedRules = withBlocks.map(id => `${id}-blocks`);

function setScript({conditions: {arguments: args}}, script) {
  if (script.length > 4096) throw Error(`Sed pattern exceeds Shield's limit: ${script.length}`);
  if (args.prefix.length) args.prefix = [regex(script)];
  else args.values.find(({name}) => name === '-e').match = regex(script);
}

function blockRule(source) {
  const rule = structuredClone(source);
  rule.id += '-blocks';
  rule.reason = 'Read or edit approved files with a sed script that names no other file.';
  setScript(rule, plainScript);
  const {arguments: args} = rule.conditions;
  // GNU sed reads options after a file too, such as `-e 'w FILE'`.
  args.operands.match = regex('(?s)[^-].*');
  const paths = [rule.requirements.targets].flat().map(({all}) => all);
  const path = {...paths.at(-1), exclude: paths.flatMap(({exclude}) => exclude)};
  rule.requirements = {argument_paths: {grammar: structuredClone(args), operands: {path}}};
  return rule;
}

export function updateSedRules(rules) {
  for (const [id, script] of Object.entries(scripts)) setScript(findEntry(rules, id), script);
  findEntry(rules, review).guidance = {
    message: 'Use a script of s, y, p, d, n and other commands that name no file, with /regex/ or line addresses and {…} blocks, and name each file. To edit in place with a block, write sed -i \'\' SCRIPT FILE on macOS or sed --in-place SCRIPT FILE on Linux. Commands that read or write a named file work outside a block. When brackets hold the delimiter, use another one, as in s|[/]|-|.',
    alternatives: ["sed -i '' '/START/,/END/s/OLD/NEW/' FILE edits a range of lines without a block"],
  };
  rules.push(...withBlocks.map(id => blockRule(findEntry(rules, id))));
}

const edit = '/^name = "acme"$/{n;s/^version = "1.0.0"$/version = "1.0.1"/;}';
const rows = [
  ['edit', ['-i', '', edit, 'README.md'], 'allow'],
  ['edit-long', ['--in-place', edit, 'README.md'], 'allow'],
  ['edit-expression', ['-i', '', '-e', edit, 'README.md'], 'allow'],
  ['edit-extended', ['-E', '-i', '', '/^(name|id)/{n;s/[0-9]+/2/g;}', 'README.md'], 'allow'],
  ['edit-several', ['-i', '', edit, 'README.md', 'package.json'], 'allow'],
  ['read', ['-n', '/acme/{n;p;}', 'README.md'], 'allow'],
  ['read-close', ['-n', '/acme/{n;p}', 'README.md'], 'allow'],
  ['read-quit', ['-n', '10{p;q;}', 'README.md'], 'allow'],
  ['read-nested', ['-n', '1,5!{/a/{N;s/x/y/;p;};}', 'README.md'], 'allow'],
  ['read-lines', ['-n', '/a/{\n  n\n  p\n}\n$p', 'README.md'], 'allow'],
  ['read-class', ['-n', '/[[:space:]]acme/{s|[^]/]*|b|;p;}', 'README.md'], 'allow'],
  ['read-next', ['n;d', 'README.md'], 'allow'],
  ['read-split', ['-n', '-e', '/a/{', '-e', 'n', '-e', 'p', '-e', '}', 'README.md'], 'allow'],
  ['stdin', ['-n', '/a/{n;p;}'], 'allow'],
  ['stdin-expression', ['-n', '-e', '/a/{n;p;}'], 'allow'],
  ['edit-outside', ['-i', '', edit, '/outside/acme.toml'], 'deny'],
  ['edit-second-outside', ['-i', '', edit, 'README.md', '../acme.toml'], 'deny'],
  ['edit-git', ['-i', '', edit, '.git/config'], 'deny'],
  ['edit-shield', ['-i', '', edit, '.shield/review/acme'], 'deny'],
  ['edit-credentials', ['-i', '', edit, '.aws/config'], 'deny'],
  ['edit-expression-outside', ['-i', '', '-e', edit, '/outside/acme.toml'], 'deny'],
  ['read-outside', ['-n', '/a/{n;p;}', '/outside/acme.toml'], 'deny'],
  ['read-credentials', ['-n', '/a/{n;p;}', '.aws/credentials'], 'deny'],
  // These name another file, run a program or can't be split safely.
  ['named-write', ['/a/{w /outside/out\n}', 'README.md'], 'ask'],
  ['named-write-flag', ['/a/{s/a/b/w /outside/out\n}', 'README.md'], 'ask'],
  ['named-read', ['/a/{r .aws/credentials\n}', 'README.md'], 'ask'],
  ['named-write-after', ['/a/{p;};w /outside/out', 'README.md'], 'ask'],
  ['execute', ['/a/{e id\n}', 'README.md'], 'ask'],
  ['execute-pattern', ['/a/{e;}', 'README.md'], 'ask'],
  ['execute-flag', ['/a/{n;s/a/b/e;}', 'README.md'], 'ask'],
  ['execute-flag-close', ['/a/{s/a/b/ge}', 'README.md'], 'ask'],
  // macOS sed writes `.git/hooks|g|` and similar files for these.
  ['hidden-write', ['-n', '{p;};s|[|]|;s|w .git/hooks|g|', 'README.md'], 'ask'],
  ['hidden-write-first', ['-n', '{p;};s|[]|]|;s|w .git/hooks|g|', 'README.md'], 'ask'],
  ['hidden-write-negated', ['-n', '{p;};s|[^]|]|;s|w .git/hooks|g|', 'README.md'], 'ask'],
  ['hidden-write-class', ['-n', '{p;};s|[[:alpha:]|]|;s|w .git/hooks|g|', 'README.md'], 'ask'],
  ['hidden-write-address', ['-n', 'n;/[/p;s/]/w .git\\/hooks/', 'README.md'], 'ask'],
  ['script-file', ['-i', '', '-e', '/a/{n;p;}', '-f', 'extra.sed', 'README.md'], 'ask'],
  ['option-after-file', ['-i', '', '{p;}', 'README.md', '-e', 'w .git/config'], 'ask'],
  ['suffix-spelling', ['-i', '{p;}', 'w.git/config', 'README.md'], 'ask'],
  ['backup', ['-i.bak', '/a/{n;p;}', 'README.md'], 'ask'],
];
// Scripts without a block. macOS sed writes a file that these seem not to name.
const hidden = 's|[|]|;s|w /outside/acme|g|';
const bracketRows = [
  ['hidden-read', ['-n', hidden, 'README.md'], 'ask'],
  ['hidden-stdin', ['-n', hidden], 'ask'],
  ['hidden-first', ['-n', 's|[]|]|;s|w /outside/acme|g|', 'README.md'], 'ask'],
  ['hidden-negated', ['-n', 's|[^]|]|;s|w /outside/acme|g|', 'README.md'], 'ask'],
  ['hidden-class', ['-n', 's|[[:alpha:]|]|;s|w /outside/acme|g|', 'README.md'], 'ask'],
  ['hidden-lone', ['-n', 's|[[|]|;s|w /outside/acme|g|', 'README.md'], 'ask'],
  ['hidden-address', ['-n', '/[/p;s/]/w .git\\/hooks/', 'README.md'], 'ask'],
  ['hidden-edit', ['-i', '', hidden, 'README.md'], 'ask'],
  ['hidden-edit-gnu', ['-i', hidden, 'README.md'], 'ask'],
  ['hidden-edit-long', ['--in-place', hidden, 'README.md'], 'ask'],
  ['hidden-write', [`${hidden};w build/out`, 'README.md'], 'ask'],
  ['hidden-expression', ['-n', '-e', hidden, 'README.md'], 'ask'],
  ['hidden-stdin-expression', ['-n', '-e', hidden], 'ask'],
  ['hidden-edit-expression', ['-i', '', '-e', hidden, 'README.md'], 'ask'],
  // Brackets that both read the same way stay allowed.
  ['digits', ['-E', 's/[0-9]+[a-z]?/x/g', 'README.md'], 'allow'],
  ['class', ['-n', '/^[[:space:]]*#/p', 'README.md'], 'allow'],
  ['other-delimiter', ['s|[^/]*$||', 'README.md'], 'allow'],
  ['escaped-delimiter', ['s/[^\\/]*$//', 'README.md'], 'allow'],
  ['both-brackets', ['-i', '', 's/[][]//g', 'README.md'], 'allow'],
  ['not-bracket', ['s/\\[[^[]*\\]//; s/[^]]*$//', 'README.md'], 'allow'],
  ['escaped-brackets', ['-i', 's/\\[acme\\]/x/', 'README.md'], 'allow'],
  ['named-write', ['-n', 's/[a-z]*/x/w build/out', 'README.md'], 'allow'],
  ['named-write-outside', ['-n', 's/[a-z]*/x/w /outside/out', 'README.md'], 'deny'],
];
/** Independent expected decisions, run from the registry's root. */
export const sedCases = [
  ...bracketRows.map(([name, args, expected]) => ({name: `sed-brackets-${name}`, argv: ['sed', ...args], expected})),
  ...rows.map(([name, args, expected]) => ({name: `sed-block-${name}`, argv: ['sed', ...args], expected})),
  {name: 'sed-block-edit-shell', ...shell(`sed -i '' '${edit}' README.md`), expected: 'allow'},
  {name: 'sed-block-pipe-shell', ...shell("cat README.md | sed -n '/acme/{n;p;}'"), expected: 'allow'},
  {name: 'sed-block-outside-shell', ...shell(`sed -i '' '${edit}' /outside/acme.toml`), expected: 'deny'},
];
