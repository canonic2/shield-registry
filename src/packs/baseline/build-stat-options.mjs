// Baseline 0.21.21: accept every stat option, since stat only reads metadata,
// and let unparsed forms of harmless programs run like any program no pack covers.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {unparsedHarmlessCases} from './unparsed-harmless-cases.mjs';
import {statOptionCases} from './stat-option-cases.mjs';
import {unknownOptionCases} from './unknown-option-cases.mjs';

export const version = '0.21.21';
export const previous = packDirectory('baseline', '0.21.20');
export const directory = packDirectory('baseline', version);
export const statRule = 'metadata-stat';
export const reviewRule = 'review-unparsed-known';
// Programs whose every form only prints, waits or hashes. Their known risky
// forms keep their own rules, such as date-change-clock; other forms are
// allowed like any program no pack covers instead of asking. ps and pgrep stay
// reviewed: their unparsed forms can print command lines holding credentials;
// ipconfig's `set` changes the network configuration; digest tools check paths
// and shasum runs as Perl; uuidgen counts are bounded; mktemp creates files.
export const harmless = ['date', 'true', 'false', ':', 'seq', 'sleep', 'uname', 'pwd', 'ulimit', 'pg_isready'];
export const clockRule = 'date-change-clock';
// -s/--set sets the clock anywhere in the command, such as `date -r 0 -s now`.
// A bare time operand stays checked first only: later, it can't be told apart
// from an epoch value such as `date -r 1797469278`, and setting needs root.
export const clockOption = {id: 'date-set-option', conditions: {domain: 'argv', executable: null,
  arguments: {kind: 'risk_tokens', prefix: [], any_of: [{regex: '-s.*|--set(?:=.+)?'}]}}};
export const isHarmless = name => harmless.includes(name.replace(/^.*\//, ''));
export const cases = {...statOptionCases, cases: [...statOptionCases.cases, ...unparsedHarmlessCases,
  ...unknownOptionCases]};

// A pack can't know every option of every tool, so tools Baseline allows take
// options it doesn't list. Like read-cat-checked-operands, each rule below
// sits beside the tool's portable rule and checks every operand's path; an
// unlisted option's separate value stays an operand and is checked too. Values
// are declared so their arguments aren't read as paths, and only the options
// known to write, run a program or read an unchecked file list are forbidden,
// which leaves them to review.
export const checkedOperands = {
  'read-diff': {values: ['-U', '-C', '-x', '-X', '-I', '-F', '-L', '-W', '--from-file', '--to-file'],
    forbid: ['--from-file', '--to-file']},
  'read-cmp': {values: ['-i', '-n']},
  'read-comm': {},
  'read-paste': {values: ['-d']},
  'read-column': {values: ['-s', '-c', '-o', '-N', '-R', '-H', '-O', '-E', '-W', '-l', '-r', '-C']},
  'read-nl': {values: ['-b', '-d', '-f', '-h', '-i', '-n', '-s', '-v', '-w', '-l']},
  'write-tee': {},
};
// Rules with no path requirement only need to stop refusing unlisted options.
export const openRules = {
  'text-tr': {}, 'filesystem-space': {},
  'space-du': {values: ['-d', '-B', '--files0-from'], forbid: ['--files0-from']},
  'type-file': {flags: ['-C', '--compile'], values: ['-m', '-f', '-e', '-P'], forbid: ['-C', '--compile']},
  'list-tree': {flags: ['-R'], values: ['-o', '-H', '-T'], forbid: ['-R', '-o']},
};

const declare = (grammar, {flags = [], values = [], forbid = []}) => Object.assign(grammar, {
  flags: [...grammar.flags, ...flags.filter(name => !grammar.flags.includes(name))],
  values: [...grammar.values, ...values.filter(name => !grammar.values.some(value => (value.name ?? value) === name))],
  operands: true, unknown_options: 'skip', ...(forbid.length ? {forbid: [...grammar.forbid ?? [], ...forbid]} : {})});

function addCheckedOperands(pack, id, options) {
  const source = pack.rules.find(rule => rule.id === id);
  const grammar = declare({kind: 'options', prefix: [], flags: [], values: []}, options);
  const rule = {id: `${id}-checked-operands`, conditions: {domain: 'argv', executable: source.conditions.executable,
    arguments: grammar, argument_paths: {grammar, operands: {path: source.requirements.targets.all}}},
  decision: source.decision};
  pack.rules.splice(pack.rules.indexOf(source) + 1, 0, rule);
}

export async function baselineStatOptionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // BSD and GNU stat options only select what metadata to print and how, such
  // as BSD's `-t timefmt`. None writes, executes or follows another input.
  pack.rules.find(rule => rule.id === statRule).conditions.arguments.unknown_options = 'skip';
  const review = pack.rules.find(rule => rule.id === reviewRule).conditions.executable;
  review.one_of = review.one_of.filter(name => !isHarmless(name));
  const clock = pack.rules.find(rule => rule.id === clockRule);
  pack.rules.splice(pack.rules.indexOf(clock) + 1, 0, {...structuredClone(clock), ...clockOption,
    conditions: {...clockOption.conditions, executable: structuredClone(clock.conditions.executable)}});
  for (const [id, options] of Object.entries(checkedOperands)) addCheckedOperands(pack, id, options);
  for (const [id, options] of Object.entries(openRules))
    declare(pack.rules.find(rule => rule.id === id).conditions.arguments, options);
  return pack;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', 'commands.json', ...await caseFileNames(previous)])
    await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await baselineStatOptionsPack()) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(cases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), `# Baseline permissions ${version}

\`stat\` accepts every option in every profile, including BSD \`-t\` time
formats and GNU options Baseline didn't list, because no \`stat\` option
writes, runs a program or reads anything beyond file metadata. For example:

\`\`\`sh
stat -f '%N | modified=%Sm | bytes=%z' -t '%Y-%m-%dT%H:%M:%S%z' package.json
stat --terse --file-system .
\`\`\`

Forms Baseline doesn't parse of programs that only print, wait or hash, such
as \`date\`, \`seq\`, \`uname\` and \`sleep\`, no longer ask.
They run like any program no pack covers: allowed outside Strict. Their known
risky forms keep their own rules, so setting the clock still asks:

\`\`\`sh
date -r 1797469278
uname -o
\`\`\`

Like \`cat\`, \`head\`, \`tail\`, \`wc\`, \`cut\` and \`sort\` already did,
\`diff\`, \`cmp\`, \`comm\`, \`paste\`, \`column\`, \`nl\`, \`tee\`, \`tr\`, \`df\`,
\`du\`, \`file\` and \`tree\` take options Baseline doesn't list, with every
operand's path still checked. Only options known to write, run a program or
read an unchecked file list are reviewed: \`diff --to-file\`, \`file -C\`,
\`tree -o\`/\`-R\` and \`du --files0-from\`:

\`\`\`sh
diff --unified=3 --color=never a.txt b.txt
tree -J --prune .
\`\`\`

Other behavior follows [0.21.20](../0.21.20/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-stat-options.test.mjs\`.
`);
}

if (isMain(import.meta.url)) await build();
