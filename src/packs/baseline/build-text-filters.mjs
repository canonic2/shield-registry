// Baseline 0.21.31, issues #141–144, #148, #149, #162, #163, #165–167, #170 and #173–175.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases} from './text-filter-cases.mjs';
import {bracketRules, currentInput, streamSubstitutions} from './stream-filters.mjs';
import {streamCases} from './stream-filter-cases.mjs';
import {signingCases, signingMetadata, signingRules} from '../shared/signing-metadata.mjs';
import {backupRules, fileCases, listingOptions, sedBackups} from './listings-and-backups.mjs';
import {
  cdReadOnlyGuidance, envAssignments, envCdGrepCases, envCdGrepGuide, envRules, grepContextRules,
  grepSeparateContext, removedEnvRules, replacedGrepCases,
} from './env-cd-grep.mjs';

export const previous = packDirectory('baseline', '0.21.30');
export const version = '0.21.31';
export const directory = packDirectory('baseline', version);

// Only the extra forms need this grammar. Keep the existing rules for other
// programs, including division and comments. A slash can start a regular
// expression at the start of a pattern or after ~, never after an operand.
function awkExpressions() {
  const quoted = String.raw`"(?:[^"\\\r\n@]|\\[^\r\n@])*"`;
  const pattern = String.raw`/(?:[^/\\\r\n\[]|\\[^\r\n]|\[[^/\\\r\n\[\]]+\])+/`;
  const token = String.raw`(?:[^"\\/#(){}|>@\r]|${quoted}|\|\||~[ \t]*${pattern})`;
  // Before the first action, > compares. In an action it can redirect print
  // or printf, so only admit it inside balanced parentheses, up to two deep.
  const inner = String.raw`\((?:${token}|>)*\)`;
  const group = String.raw`\((?:${token}|>|${inner})*\)`;
  const test = String.raw`(?:\s*!?\s*${pattern})?(?:${token}|>|${group})*`;
  const action = String.raw`\{(?:${token}|>=|${group}|[{}])*`;
  return regex(`${test}(?:${action})?`);
}

function addAwkRule(rules) {
  const rule = structuredClone(findEntry(rules, 'read-awk-program'));
  rule.id = 'read-awk-expressions';
  rule.reason = 'Compare values or match alternatives in awk on standard input or approved files.';
  const {arguments: args, argument_paths: paths} = rule.conditions;
  // Both grammars must match the same program after -F and -v. Check the
  // syntax in one and exclude risky words and options in the other. With no
  // operands awk reads standard input. Otherwise every file is checked.
  args.prefix = [awkExpressions()];
  args.operands.min = 0;
  paths.grammar.prefix = [{not: regex(String.raw`(?s)-.*|[^{]*\bprintf?\b.*|.*(?:system|getline|ARGV|ENVIRON|>>).*`)}];
  rules.push(rule);
  findEntry(rules, 'review-awk').guidance.message =
    'Use an inline awk filter and files in approved folders. A bare getline can advance the current input, and a simple regex can match @. Other getline forms, redirection, command pipes, system, ARGV, ENVIRON, @ directives or calls and ambiguous programs need review.';
}

function checkJq(rules) {
  // With a file, read-jq-filters asks Shield to check the program (including
  // -f and --from-file) and every input. A risk token anywhere in argv would
  // override that check even for a field, a quoted string or a file name.
  const review = findEntry(rules, 'jq-load-or-read-environment');
  const stdin = findEntry(rules, 'stdin-jq-filters');
  review.conditions.arguments = structuredClone(stdin.conditions.arguments);
  review.conditions.arguments.operands.match = regex(String.raw`(?s)\s*(?:env\b|\$ENV\b|(?:include|import)\s).*`);
  findEntry(rules, 'review-jq').guidance.message =
    'Use an inline filter or a readable -f file and inputs in approved folders. Environment reads, imports and module paths such as -L need review. Use shell redirection to save output.';

  // A filter on stdin has no file target. Add a small grammar for field
  // selections and string tests there. Only a field can start with a dot,
  // and a quoted string cannot interpolate code with \( ... ).
  const fields = structuredClone(stdin);
  fields.id = 'stdin-jq-fields';
  fields.reason = 'Select fields and test strings in jq on standard input.';
  const string = String.raw`"(?:[^"\\\r\n]|\\["\\/bfnrt])*"`;
  const field = String.raw`\.[a-zA-Z_][a-zA-Z_0-9]*`;
  fields.conditions.arguments.operands.match =
    regex(String.raw`(?:\.?${string}|${field}|\.\[|[\s0-9\[\]()?,;|=!<>]|(?:select|test|match|map|contains|startswith|endswith|and|or|not)\b)+`);
  rules.push(fields);
}

// #148. On macOS -l with -f prints full command lines. Keep that combination
// out of the name-only grammar even when the flags are split or reordered.
function exactProcessNames(rules) {
  const {executable, arguments: lookup} = findEntry(rules, 'process-lookup').conditions;
  const flags = lookup.flags.filter(flag => !['-f', '--full'].includes(flag));
  rules.push({
    id: 'process-exact-name', decision: 'allow', reason: 'Check exact process names without listing command arguments.',
    conditions: {domain: 'argv', executable, arguments: {...lookup, flags: [...flags, '-l', '-q'], require_any: ['-x', '--exact']}},
  });
  const fallback = findEntry(rules, 'review-unparsed-known').conditions.executable;
  fallback.one_of = fallback.one_of.filter(name => !executable.one_of.includes(name));
  rules.push({
    id: 'review-pgrep', decision: 'ask', fallback: true, reason: 'Review other process searches.',
    conditions: {domain: 'argv', executable, arguments: {kind: 'any'}},
    guidance: {message: 'Use pgrep -lx PATTERN to list exact process names, or pgrep -xq PATTERN to check for a match without printing it.'},
  });
}

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  addAwkRule(pack.rules);
  checkJq(pack.rules);
  listingOptions(pack.rules);
  sedBackups(pack);
  streamSubstitutions(pack.rules);
  currentInput(pack.rules);
  exactProcessNames(pack.rules);
  signingMetadata(pack);
  envAssignments(pack.rules);
  cdReadOnlyGuidance(pack.rules);
  grepSeparateContext(pack.rules);
  // #149. Baseline supplies the message for a denied host read even if a
  // second pack also denies it. No portable path root represents the home
  // directory, so give a conditional example without granting a new root.
  findEntry(pack.rules, 'file-read').on_unmet.message =
    'Read only from approved folders. For a Workbench screenshot, run workbench page screenshot with --save and open the saved copy in .canonic/.handoffs/.';
  return pack;
}

export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const command = name => index.commands.find(entry => entry.name === name);
  command('awk').rule_ids.push('stdin-awk-program', 'read-awk-program', 'read-awk-expressions', 'read-awk-next-record');
  command('jq').rule_ids.push('stdin-jq-fields');
  command('sed').rule_ids.push(...backupRules, ...bracketRules);
  command('pgrep').rule_ids.push('process-exact-name', 'review-pgrep');
  command('security').rule_ids.push(...signingRules.map(rule => rule.id));
  command('env').rule_ids = command('env').rule_ids.filter(id => !removedEnvRules.includes(id));
  command('env').rule_ids.push(...envRules);
  command('grep').rule_ids.push(...grepContextRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const caseFiles = async () => {
  const retained = (await retainedCases(previous, ['awk-program-compare', 'awk-program-alternation'])).map(document => ({
    ...document,
    cases: document.cases.map(row => replacedGrepCases.includes(row.name) ? {...row, expected: 'allow'} : row),
  }));
  return [...retained,
    {...cases, cases: [...cases.cases, ...fileCases, ...streamCases, ...envCdGrepCases]}, signingCases({baseline: true})]
    .map((document, index) => [caseFileName(index), document]);
};

export const guide = () => `# Baseline permissions ${version}

## Filtering text with awk

Use comparisons in patterns and parentheses, alternatives in a regular
expression, a literal pipe in a string or logical OR on standard input and
files in approved folders.

\`\`\`sh
awk 'length > 82' README.md
awk '/(red|green)/ {print $2}' README.md
awk '/name@example.com/ {print $2}' README.md
awk 'NR==1{getline;print}' README.md
awk '{if ($1 > 10 || $2 > 20) print}' README.md
\`\`\`

Redirecting output, piping to a command, loading code, reading the environment
and changing the input list still ask. So do ambiguous forms. The extra check
recognizes regular expressions (including a literal \`@\`) at the start of a
pattern or after \`~\`, and comparisons before the first action or inside up to
two levels of parentheses. \`@include\`, \`@load\` and indirect \`@fn()\` calls still
ask.

A bare \`getline\` advances the current input. A line-number test or a regular
expression can select the record. The action can print the next record or a
field. Reading another file or command with \`getline\` still asks.

## Substituting text with sed

On standard input, a single substitution such as \`sed -E 's/[,/]/_/g'\` can
use a slash inside a simple bracket expression. For more complex expressions
or file operands, change the delimiter to avoid differences between sed
implementations, as in \`sed -E 's|[,/]|_|g'\`.

In an \`s\` replacement a backslash can escape a literal line break. This
works with standard input and checked file operands, including macOS
in-place edits with \`-i ''\`. The multiline form cannot execute a command or
open another file from the script.

## Reading JSON with jq

Shield checks the contents of \`-f FILE\` and \`--from-file FILE\` like an inline
filter on Shield 0.92.0 and later. Earlier versions still ask for program
files. The program and every input must be in approved read folders.

\`\`\`sh
jq -c '.cases[] | .env' data.json
jq -c '.cases[] | select(.name | test("^env-"))' data.json
jq -r -f filter.jq data.json
\`\`\`

Fields and string tests can use the word \`env\`. Calling \`env\`, reading \`$ENV\`,
loading modules with \`import\` or \`include\` and adding a module path with \`-L\`
still ask.

## Checking exact process names

Use \`pgrep -lx "cargo|rustc|cargo-nextest"\` to list matching names and IDs,
or \`pgrep -xq "cargo|cargo-nextest|rustc"\` to check for a match quietly.
Listing full arguments with \`pgrep -fl\` stays blocked.

## Listing files and keeping sed backups

Use \`ls -la --time-style=long-iso docs\`, \`ls --zero docs\` or \`ls --color=auto\`
with a Shield build that recognizes GNU listing options. Shield checks every
listed path, including the current directory when no path is given. An unknown
option asks. Recursive listings that follow links remain blocked.

\`sed -i.bak 's/one/two/' README.md\` and
\`sed --in-place=.bak -e 's/one/two/' README.md\` check both \`README.md\` and
\`README.md.bak\` as writes. Both must be in approved write folders. Wildcard
and directory suffixes and backups with block scripts still ask.

## macOS signing metadata

The \`signing_metadata\` setting defaults to \`allow\` for two exact queries,
using \`security\` or \`/usr/bin/security\`.

\`\`\`sh
security find-identity -v -p codesigning
security find-certificate -a -c "Apple Development" -p
\`\`\`

Choose \`ask\` to review these lookups of developer names, team identifiers
and public certificates. Other selectors, named keychains and extra options
stay outside this rule. Password reads, dumps and exports stay blocked.
Shield checks each later command in a pipeline separately.

The separate \`provisioning_profiles\` setting defaults to \`allow\` for
\`security cms -D -i target/App.app/embedded.mobileprovision\` with the same
two executable names. The resolved file must exist in a readable app bundle.
The output goes to standard output. Choose \`ask\` to review the team and
device identifiers the profile may list.

Shield checks other stages independently. It can verify the input file
beside \`awk '{print $1}'\`. A pipeline with \`awk 'NR==1{getline;print}'\`
still asks because Shield cannot confirm that the filter leaves files
unchanged while the decoder reads the profile.

## Reading tool output

If a tool stores a result outside the approved folders, look for an option
to save it in the project. The file-read refusal gives Workbench as an example.
Use \`workbench page screenshot\` with \`--save\` and read the path in \`saved\`.

${envCdGrepGuide}
Other decisions follow [0.21.30](../0.21.30/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-text-filters.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
