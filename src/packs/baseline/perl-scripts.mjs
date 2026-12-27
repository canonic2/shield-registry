// Perl substitutions for Baseline 0.21.30, issue #139.
//
// Perl can run any code, so only a script made of substitutions is allowed. The
// patterns below read it as Perl does: `$x[…]`, `@{[…]}` and `${\…}` run code in
// a pattern or replacement, and `(?{…})` does in a pattern. So `$` is only an
// anchor or a capture such as $1, and a capture is never followed by a subscript.
import {findEntry} from '../shared/action-settings.mjs';
import {regex, shell} from '../shared/allow-by-default.mjs';

export const perlRules = ['edit-perl', 'edit-perl-form', 'review-perl-attached', 'review-perl'];
export const perlCapabilities = ['trust-execution-v1'];

/** Statements of s///, tr/// and y/// that read and run nothing else. */
function perlScript() {
  const capture = String.raw`\$(?:[0-9]+|&|\{[0-9]+\})`;
  // \c takes the next character, also a backslash, and \N a name.
  const escape = String.raw`\\[^\ncN]`;
  const statements = ['/', '|', '#'].map(end => {
    const anchor = end === '|' ? String.raw`\$\)` : String.raw`\$[)|]`;
    // \E, \Q and case changes could join the parts of a code block.
    const literal = String.raw`\\[^\ncNEQULluF]`;
    const group = String.raw`\(+(?:\?[^?{(^p$@\\\n${end}]|[^?*($@\\\n${end}]|${literal}|${anchor})`;
    const pattern = String.raw`(?:[^($@\\\n${end}]|${literal}|${group}|${anchor})*\$?`;
    // A digit right after a capture belongs to it, as in $10.
    const after = String.raw`(?:[^0-9\[{$@\\\n${end}-]|-[^\[{>$@\\\n${end}-]|-?${escape})`;
    const captures = `${capture}(?:-?${capture})*`;
    const replacement = String.raw`(?:[^$@\\\n${end}]|${escape}|${captures}${after})*(?:${captures}-?)?`;
    const list = String.raw`(?:[^\\\n${end}]|\\[^\n])*`;
    const mark = end === '|' ? String.raw`\|` : end;
    return `s${mark}${pattern}${mark}${replacement}${mark}[gims]*|(?:tr|y)${mark}${list}${mark}${list}${mark}[cds]*`;
  });
  return String.raw`[ \t\n;]*(?:(?:${statements.join('|')})[ \t\n]*(?:;[ \t\n;]*|$))+`;
}

// -0777 is read as the digits 0 and 7.
const perlFlags = ['-p', '-n', '-i', '-w', '-0', '-7'];
const perlScripts = ['-e', '-E'];
// Perl takes the rest of the word after these: `-pie` has the backup suffix e.
const attached = regex('(?s)-[0-9A-Za-z]*[eEi].+');
// Perl's <> runs or opens a name such as `acme|` or `>acme`.
const perlFile = regex(String.raw`[^\s|<>&=+-](?:[^|<>\r\n]*[^\s|<>])?`);

export function addPerlRules(pack) {
  const perl = {one_of: ['perl', '/bin/perl', '/usr/bin/perl', '/usr/local/bin/perl', '/opt/homebrew/bin/perl']};
  const script = perlScript();
  if (script.length > 4096) throw Error(`Perl pattern exceeds Shield's limit: ${script.length}`);
  const edit = {kind: 'options', prefix: [], flags: perlFlags, values: perlScripts.map(name => ({name, match: regex(script)})),
    require_any: perlScripts, short_attached: false, parse: 'stop_at_operand', operands: {match: perlFile, min: 1, max: 256}};
  const {path} = findEntry(pack.rules, 'edit-sed-blocks').requirements.argument_paths.operands;
  const allowed = (id, conditions, rest) => ({id, decision: 'allow', ...rest, reason: 'Edit approved files with Perl substitutions that run no code.',
    conditions: {domain: 'argv', executable: perl, cwd: {within: {root: 'write'}}, arguments: edit, ...conditions},
    requirements: {argument_paths: {grammar: edit, operands: {kind: 'file', path}}},
    on_unmet: {decision: 'ask', message: 'Name existing files in approved write folders. Credential files, .git and Shield files need approval.'}});
  pack.rules.push(...structuredClone([
    // PERL5OPT adds options, which can load code. Only the agent hook reports it,
    // so a preview of the arguments is decided by the second rule. That one
    // doesn't trust the code, so while PERL5OPT is set the hook still asks.
    allowed(perlRules[0], {environment: {unset_or_empty: ['PERL5OPT']}}, {trust_execution: true}),
    allowed(perlRules[1]),
    {id: perlRules[2], decision: 'ask', reason: 'Perl reads the letters after -e or -i as code or a backup suffix.',
      conditions: {domain: 'argv', executable: perl, arguments: {kind: 'risk_tokens', prefix: [], any_of: [attached]}},
      guidance: {message: 'End the option with -e or -i, as in perl -pi -e SCRIPT FILE. Backup suffixes need approval.'}},
    {id: perlRules[3], decision: 'ask', fallback: true, reason: 'Perl can run any code.',
      conditions: {domain: 'argv', executable: perl, arguments: {kind: 'any'}},
      guidance: {message: 'To edit files, use perl -pi -e SCRIPT FILE with only s///, tr/// and y/// statements separated by ;, delimited by /, | or #, with the flags g, i, m and s. Variables other than captures such as $1, code blocks, modules and script files need approval.',
        alternatives: ["sed -i '' SCRIPT FILE on macOS or sed --in-place SCRIPT FILE on Linux"]}},
  ]));
  const review = findEntry(pack.rules, 'review-unparsed-known').conditions.executable;
  review.one_of = review.one_of.filter(name => !perl.one_of.includes(name));
}

const file = 'src/main.mjs';
const perl = (script, expected, options = '-pi -e', files = [file]) => [[...options.split(' '), script, ...files], expected];
/** Perl requests, each as [name, [arguments, decision]]. */
const perlRows = [
  ['substitution', perl('s/one/two/', 'allow')],
  ['across-lines', perl(String.raw`s/one\n/two\n/; s/x/y/g`, 'allow', '-0pi -e')],
  ['whole-file', perl('s/one/two/gims;', 'allow', '-0777 -pi -e')],
  ['whole-file-cluster', perl('s/one/two/', 'allow', '-0777pi -e')],
  ['separate', perl('s/one/two/', 'allow', '-p -i -e')],
  ['print', perl('s/one/two/', 'allow', '-pe')],
  ['print-cluster-in-place', perl('s/one/two/', 'allow', '-i -pe')],
  ['silent', perl('s/one/two/', 'allow', '-ni -e')],
  ['features', perl('s/one/two/', 'allow', '-pi -E')],
  ['several-scripts', perl('s/one/two/', 'allow', '-pi -e s/a/b/ -e')],
  ['several-files', perl('s/one/two/', 'allow', '-pi -e', [file, 'README.md'])],
  ['captures', perl('s/(a)-(b)$/$2-$1 <$1> ${1}x $&/', 'allow')],
  ['groups', perl(String.raw`s/(?:a|b$)(?=c)(?<n>\d{2,3})[^()x]*\(\$x\)/\U$1\E \@acme \$5/`, 'allow')],
  ['bar', perl(String.raw`s|src/a|src/b|g; s#a/b#c/d#`, 'allow')],
  ['transliterate', perl('tr/a-z/A-Z/; y/$@/xy/; tr/a//d', 'allow')],
  // These run code.
  ['evaluate', perl('s/one/system("touch acme")/e', 'ask')],
  ['evaluate-twice', perl('s/one/$1/gee', 'ask')],
  ['pattern-code', perl('s/a(?{ system("acme") })//', 'ask')],
  ['pattern-code-late', perl('s/a(??{ `acme` })//', 'ask')],
  ['pattern-code-condition', perl('s/(?(?{ `acme` })a|b)//', 'ask')],
  ['pattern-code-verb', perl('s/a(*{ `acme` })//', 'ask')],
  ['pattern-code-escaped', perl(String.raw`s/a\c\(?{ system("acme") })//`, 'ask')],
  ['pattern-code-joined', perl(String.raw`s/a(\E?{ system("acme") })//`, 'ask')],
  ['pattern-variable', perl('s/$x[`acme`]//', 'ask')],
  ['pattern-list', perl('s/@{[`acme`]}//', 'ask')],
  ['replacement-list', perl('s/a/@{[`acme`]}/', 'ask')],
  ['replacement-reference', perl('s/a/${\\ system("acme")}/', 'ask')],
  ['replacement-block', perl('s/a/${ `acme` }/', 'ask')],
  ['replacement-element', perl('s/(a)/$1[`acme`]/', 'ask')],
  ['replacement-element-braces', perl('s/(a)/${1}[`acme`]/', 'ask')],
  ['replacement-second-digit', perl('s/(a)/$10[`acme`]/', 'ask')],
  ['replacement-second-digit-key', perl('s/(a)/$2-$12{`acme`}/', 'ask')],
  ['replacement-key', perl('s/(a)/$1{`acme`}/', 'ask')],
  ['replacement-arrow', perl('s/(a)/$1->[`acme`]/', 'ask')],
  ['replacement-late-element', perl('s/(a)/$1-$1[`acme`]/', 'ask')],
  ['replacement-escaped', perl('s/a/\\c\\${\\ system("acme")}/', 'ask')],
  ['environment-value', perl('s/a/$ENV{HOME}/', 'ask')],
  ['command', perl('s/a/b/; system("acme")', 'ask')],
  ['command-first', perl('`acme`; s/a/b/', 'ask')],
  ['condition', perl('s/a/b/ if `acme`', 'ask')],
  ['next-line', perl('s/a/b/;\nsystem("acme")', 'ask')],
  ['begin', perl('BEGIN { system("acme") } s/a/b/', 'ask')],
  ['other-delimiter', perl('s{a}{`acme`}e', 'ask')],
  ['second-script', perl('system("acme")', 'ask', '-pi -e s/a/b/ -e')],
  ['module', perl('s/a/b/', 'ask', '-MAcme -pi -e')],
  ['module-later', perl('s/a/b/', 'ask', '-pi -MAcme -e')],
  ['library', perl('s/a/b/', 'ask', '-Iacme -pi -e')],
  // Here -i takes the e as a backup suffix, and Perl runs the next word.
  ['suffix', perl('s/a/b/', 'ask', '-pie')],
  ['suffix-backup', perl('s/a/b/', 'ask', '-pi.orig -e')],
  ['attached-script', [['-pes/a/b/', file], 'ask']],
  ['script-then-option', perl('s/a/b/', 'ask', '-ep')],
  ['suffix-folder', perl('s/a/b/', 'ask', '-pi/outside/* -e')],
  ['script-file', [['scripts/build-pack.pl'], 'ask']],
  ['no-file', [['-pi', '-e', 's/a/b/'], 'ask']],
  ['version', [['-v'], 'ask']],
  // Names that Perl's <> opens as a command or another file.
  ['file-pipe', perl('s/a/b/', 'ask', '-pe', ['acme|'])],
  ['file-pipe-first', perl('s/a/b/', 'ask', '-pe', ['|acme'])],
  ['file-output', perl('s/a/b/', 'ask', '-pe', ['>README.md'])],
  ['file-space', perl('s/a/b/', 'ask', '-pe', [' acme |'])],
  ['outside', perl('s/a/b/', 'ask', '-pi -e', ['/outside/acme.txt'])],
  ['missing', perl('s/a/b/', 'ask', '-pi -e', ['acme.txt'])],
  ['folder', perl('s/a/b/', 'ask', '-pi -e', ['src'])],
  ['second-outside', perl('s/a/b/', 'ask', '-pi -e', [file, '../acme.txt'])],
  ['git', perl('s/a/b/', 'ask', '-pi -e', ['.git/config'])],
  ['shield-review', perl('s/a/b/', 'ask', '-pi -e', ['.shield/review/acme.json'])],
  ['credentials', perl('s/a/b/', 'ask', '-pi -e', ['.ssh/config'])],
];
const quote = word => `'${word.replaceAll("'", `'\\''`)}'`;
const named = (prefix, rows) => rows.map(([name, request, expected]) => ({name: `${prefix}-${name}`, ...request, expected}));
/** Independent expected decisions, run from the registry's root. */
export const perlCases = [
  ...named('perl', perlRows.flatMap(([name, [args, expected]]) => [
    [name, {argv: ['perl', ...args]}, expected],
    [`${name}-shell`, shell(['perl', ...args.map(quote)].join(' ')), expected]])),
  ...named('perl', [['absolute-tool', {argv: ['/usr/bin/perl', '-pi', '-e', 's/a/b/', file]}, 'allow'],
    ['variable', shell(`perl -pi -e "s/a/$ACME/" ${file}`), 'ask'],
    ['options-variable', shell(`PERL5OPT=-MAcme perl -pi -e 's/a/b/' ${file}`), 'ask']]),
];

export const perlGuide = `## Editing with Perl

Perl substitutions in approved files are decided like \`sed -i\`:

\`\`\`sh
perl -pi -e 's/one/two/g' src/app.ts
perl -0pi -e 's/one\\n/two\\n/; tr/a-z/A-Z/' src/app.ts
\`\`\`

The script may only have \`s\`, \`tr\` and \`y\` statements separated by \`;\`, with \`/\`,
\`|\` or \`#\` as the delimiter, and the \`g\`, \`i\`, \`m\` and \`s\` flags. A replacement may
use captures such as \`$1\`. Everything that can run code asks: the \`e\` flag, other
variables, code blocks, modules, script files, and a set \`PERL5OPT\`. So do backup
suffixes and file names that Perl would open as a command. The prompt names the
accepted form and the matching \`sed\` command.
`;
