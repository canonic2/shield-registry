// Baseline 0.21.30: decide `find -delete` by its folders, as `rm -r` is, for
// issue #128, and explain a reader whose files Shield could not determine, for
// issue #127. Read `diff` options after the files, for issue #130. Perl
// substitutions, for issue #139, are in perl-scripts.mjs.
//
// Every `find` with `-delete` asked, also in the agent's own temporary folder,
// where `rm -r` is allowed. Shield does not model what `-delete` removes, so a
// gate checks the start folders with their whole trees. It lists the tests it
// accepts, because an unlisted one could be an action or name another folder.
//
// The fallback for `cat`, `head`, `tail` and `wc` had its own advice, which
// replaces Shield's. Shield names the command and the substitution, wildcard or
// variable it could not resolve, so the fallback no longer has any. The agent
// hook then returns the request to the agent to rewrite, without a prompt. The
// two forms with a cause of their own have their own rules.
//
// Shield's model of `diff` takes every word after the first file as a file, so
// `diff A B --brief` was denied for a missing file. `read-diff` now leaves that
// order to `read-diff-checked-operands`, which knows options from files.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, regex, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {addPerlRules, perlCapabilities, perlCases, perlGuide, perlRules} from './perl-scripts.mjs';

export const version = '0.21.30';
export const previous = packDirectory('baseline', '0.21.29');
export const directory = packDirectory('baseline', version);

const [read, actions, reader, unparsed] = ['read-find', 'review-find-actions', 'shared-unsupported-cat', 'review-unparsed-known'];
const diff = 'read-diff';
const [deletion, unknown, rotating, listed] = ['remove-find', 'review-find', 'review-tail-rotating', 'review-wc-file-list'];
export const changedRules = [read, actions, reader, unparsed, diff];
export const addedRules = [deletion, unknown, rotating, listed, ...perlRules];
export const addedGates = ['find-delete-folders'];
export const addedCapabilities = ['preconditions-v1', ...perlCapabilities];

// Tests and actions that only select entries or print to standard output. An
// option before the folder can follow links or name a folder, so few are listed.
const tests = ['delete', 'depth', 'xdev', 'mount', 'print', 'print0', 'printf', 'ls', 'prune', 'quit', 'empty', 'true', 'false',
  'not', 'a', 'and', 'o', 'or', 'daystart', 'noleaf', 'nouser', 'nogroup', 'readable', 'writable', 'executable',
  'ignore_readdir_race', 'noignore_readdir_race', 'warn', 'nowarn', 'mindepth', 'maxdepth', 'i?name', 'i?path', 'i?wholename',
  'i?regex', 'regextype', 'i?lname', 'x?type', 'size', 'perm', 'user', 'group', 'uid', 'gid', 'links', 'inum', 'fstype',
  '[aBcm]time', '[aBcm]min', '[ac]?newer', 'newermt'];
// The rest are folders and values, also negative numbers and modes like -u+w.
const word = regex(`(?s)[^-].*|-(?:${tests.join('|')})|-[0-9].*|-[ugoa]+[=+][rstwxX]+`);
const folder = regex('(?s)[^-(!].*');
const leading = regex('-[EPXdsx]+');

const deletionAdvice = 'find -delete removes every entry it matches. Name the folders first, each below the project or another approved write folder and without .git or Shield files in it. Leave out -L, -H, -exec and options that write files.';

function checkDeletions(pack) {
  const {executable} = findEntry(pack.rules, actions).conditions;
  // Every word that isn't an option is checked as a folder that is removed, so
  // a start folder needs no position. A value such as a name resolves in the
  // working folder, where only a protected name asks.
  const argument_paths = {grammar: {kind: 'options', prefix: [], flags: [], values: [], operands: true, unknown_options: 'skip'},
    operands: {path: findEntry(pack.rules, 'remove-rm').requirements.targets.all, recursive: true}};
  // Without a start folder, GNU find deletes from the current one.
  const starting = (...prefix) => ({arguments: {kind: 'sequence', prefix, rest: {kind: 'each', match: word}}, argument_paths});
  pack.preconditions = structuredClone([{id: addedGates[0],
    conditions: {domain: 'argv', executable, arguments: {kind: 'risk_tokens', prefix: [], any_of: ['-delete']}},
    requires_any: [starting(folder), starting(leading, folder)],
    on_unmet: {decision: 'ask', message: deletionAdvice,
      alternatives: ['Remove named files and folders with rm -r PATH...', 'List the matches first with the same find command without -delete.']}}]);
  // Shield has no targets for a deletion, so the listing rule would deny it.
  findEntry(pack.rules, read).conditions.arguments = {kind: 'sequence', prefix: [], rest: {kind: 'each', match: {not: {exact: '-delete'}}}};
  pack.rules.push({id: deletion, decision: 'allow', reason: 'Delete matching entries in approved writable folders.',
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'prefix', values: [regex('(?s).+')]}}},
  // A search whose words Shield can't read asks, with Shield's own message.
  {id: unknown, decision: 'ask', fallback: true, reason: 'Shield could not check which folders this search reads.',
    conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'any'}}});
  const review = findEntry(pack.rules, unparsed).conditions.executable;
  review.one_of = review.one_of.filter(name => !executable.one_of.includes(name));
}

/** A reader form with a cause of its own, asked with its own advice. */
const readerRule = (id, program, any_of, reason, message) => ({id, decision: 'ask', reason,
  conditions: {domain: 'argv', executable: {one_of: [program, `/bin/${program}`, `/usr/bin/${program}`]},
    arguments: {kind: 'risk_tokens', prefix: [], any_of}}, guidance: {message}});

export async function findDeletionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities = [...pack.capabilities, ...addedCapabilities].sort();
  checkDeletions(pack);
  // A later option no longer matches, as a third word or as the second file.
  Object.assign(findEntry(pack.rules, diff).conditions.arguments, {parse: 'stop_at_operand', operands: {match: regex('-|[^-].*'), min: 2, max: 2}});
  const review = findEntry(pack.rules, actions);
  review.conditions.arguments.any_of = review.conditions.arguments.any_of.filter(token => token !== '-delete');
  review.guidance.message = 'These find actions run commands or write files, so they need approval; listing and reading do not.';
  const fallback = findEntry(pack.rules, reader);
  delete fallback.guidance;
  fallback.reason = 'Shield could not check which files this command reads.';
  pack.rules.push(
    readerRule(rotating, 'tail', ['-F', '--retry', regex('--follow(?:=.*)?')], 'Follow a log by name, which can open another file later.',
      'A log followed by name can be replaced by another file. Read it once, for example with tail -n 100 FILE, or follow the open file with tail -f FILE.'),
    readerRule(listed, 'wc', [regex('--files0-from(?:=.*)?')], 'Count files named in another file.',
      'Shield can’t check files that a list names. Name them in the command: wc -l FILE...'));
  addPerlRules(pack);
  return pack;
}

/** The command index, with each new rule beside the ones for its command. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const {rules} = await findDeletionsPack();
  const added = rules.filter(({id}) => addedRules.includes(id));
  for (const command of index.commands)
    command.rule_ids.push(...added.filter(({conditions}) => conditions.executable.one_of.includes(command.name)).map(({id}) => id));
  return `${JSON.stringify(index, null, 2)}\n`;
}

const named = (prefix, rows) => rows.map(([name, request, expected]) => ({name: `${prefix}-${name}`, ...request, expected}));
/** Independent expected decisions, run from the registry's root. */
export const findDeletionCases = {schema_version: 2, cases: [
  ...named('find-delete', bothForms([
    ['contents', 'find build -mindepth 1 -delete', 'allow'],
    ['folder', 'find build/acme -delete', 'allow'],
    ['several', 'find build/acme dist -type f -delete', 'allow'],
    ['name', 'find docs -name acme.tmp -type f -print -delete', 'allow'],
    ['age', 'find build -type f -mtime +7 -delete', 'allow'],
    ['depth', 'find build -depth -maxdepth 2 -empty -delete', 'allow'],
    ['either', 'find build -name acme.log -o -name acme.tmp -delete', 'allow'],
    ['recent', 'find build -mmin -60 -delete', 'allow'],
    ['absolute-tool', '/usr/bin/find build -mindepth 1 -delete', 'allow'],
    ['before-folder', 'find -delete build', 'ask'],
    ['follow-links-cluster', 'find -EL build -delete', 'ask'],
    ['folder-option-attached', 'find -f/outside/acme build -delete', 'ask'],
    // Git and Shield files are below the project's root.
    ['root', 'find . -name acme.tmp -delete', 'ask'],
    ['git', 'find .git -name acme.lock -delete', 'ask'],
    ['shield-review', 'find .shield/review -delete', 'ask'],
    ['shield', 'find .shield -delete', 'ask'],
    ['outside', 'find /outside/acme -mindepth 1 -delete', 'ask'],
    ['second-outside', 'find build /outside/acme -delete', 'ask'],
    ['climbing', 'find build/../../acme -delete', 'ask'],
    ['no-folder', 'find -name acme.tmp -delete', 'ask'],
    ['no-folder-not', 'find ! -name acme.tmp -delete', 'ask'],
    // -f and -files0-from name start folders of their own.
    ['folder-option', 'find -f /outside/acme -delete', 'ask'],
    ['folder-option-later', 'find build -f /outside/acme -delete', 'ask'],
    ['folder-list', 'find -files0-from acme.txt -delete', 'ask'],
    ['follow-links', 'find -L build -delete', 'ask'],
    ['follow-named-links', 'find -H build -delete', 'ask'],
    ['follow-test', 'find build -follow -delete', 'ask'],
    ['file-output', 'find build -fprint /outside/acme.txt -delete', 'ask'],
    ['file-list', 'find build -fls acme.txt -delete', 'ask'],
    ['unknown-test', 'find build -acme -delete', 'ask'],
  ])),
  ...named('find-delete', [
    // From a shell, Shield itself refuses a command that find would run.
    ['exec', {argv: 'find build -delete -exec touch {} +'.split(' ')}, 'ask'],
    ['exec-shell', shell('find build -delete -exec touch {} +'), 'deny'],
    ['execdir', {argv: 'find build -execdir touch {} + -delete'.split(' ')}, 'ask'],
    ['not', shell("find build ! -name '*.md' -delete"), 'allow'],
    ['group', shell("find build \\( -name '*.log' -o -name '*.tmp' \\) -delete"), 'allow'],
    ['extended-pattern', shell("find -E build -regex '.*[.](log|tmp)' -delete"), 'allow'],
    ['from-folder', shell('cd docs && find . -name acme.tmp -delete'), 'allow'],
    ['from-outside', shell('cd /outside && find . -name acme.tmp -delete'), 'ask'],
    ['substitution', shell('find $(cat acme.txt) -delete'), 'ask'],
    ['list', shell('find build -type f'), 'allow'],
  ]),
  ...named('find', [
    ['variable', shell('find $ACME -type f'), 'ask'],
    ['name-variable', shell('find docs -name $ACME'), 'ask'],
    ['no-words', shell('find'), 'allow'],
    ['outside', shell('find /outside -name acme.txt'), 'deny'],
  ]),
  ...named('reader', bothForms([
    ['rotating', 'tail -F build/acme.log', 'ask'],
    ['rotating-long', 'tail --follow=name build/acme.log', 'ask'],
    ['retry', 'tail -f --retry build/acme.log', 'ask'],
    ['file-list', 'wc -l --files0-from=acme.txt', 'ask'],
    ['one-time', 'tail -n 100 README.md', 'allow'],
    ['count', 'wc -l README.md LICENSE', 'allow'],
  ])),
  ...named('reader', [
    ['substitution', shell('wc -l $(find docs -type f)'), 'ask'],
    ['variable', shell('cat $ACME_FILE'), 'ask'],
  ]),
  ...named('diff', bothForms([
    ['option-first', 'diff --brief README.md LICENSE', 'allow'],
    ['option-last', 'diff README.md LICENSE --brief', 'allow'],
    ['option-last-short', 'diff README.md LICENSE -q', 'allow'],
    ['option-last-value', 'diff README.md LICENSE -U 3', 'allow'],
    ['option-between', 'diff README.md -u LICENSE', 'allow'],
    ['separator', 'diff --brief -- README.md LICENSE', 'allow'],
    ['outside', 'diff README.md /outside/acme.txt', 'deny'],
    ['outside-option-last', 'diff README.md /outside/acme.txt --brief', 'ask'],
    ['climbing-option-last', 'diff README.md ../../acme.txt --brief', 'ask'],
    ['credentials-option-last', 'diff README.md .ssh/acme --brief', 'ask'],
    ['other-file-last', 'diff README.md --to-file=/outside/acme.txt', 'ask'],
    // After --, every word is a file. This one would be in the project.
    ['file-after-separator', 'diff -- README.md --brief', 'allow'],
    ['outside-after-separator', 'diff -- README.md /outside/acme.txt', 'deny'],
  ])),
  ...perlCases,
]};

export const caseFiles = async () => [...await retainedCases(previous, []), findDeletionCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Baseline permissions ${version}

## Deleting with find

\`find\` with \`-delete\` is decided by the folders it starts from, like
\`rm -r\`. These no longer ask in the project or another approved folder, such as
the agent's temporary folder:

\`\`\`sh
find build -mindepth 1 -delete
find build docs -name '*.tmp' -type f -mtime +7 -delete
\`\`\`

These still ask:

- a folder outside the approved ones, or one that is or holds \`.git\` or Shield's
  own files. The project's root does, so name a folder below it;
- no folder before the first test, or one named with \`-f\` or \`-files0-from\`;
- \`-L\`, \`-H\` and \`-follow\`, which delete through links;
- an action that runs a command or writes a file, such as \`-exec\` or
  \`-fprint\`, and any test the pack doesn't list.

The prompt now explains the deletion. It used to suggest reading the files.

## File lists Shield can't read

Shield can't know which files the substitution in
\`wc -l $(find docs -type f)\` names. It used to ask the user with general advice.
Now the agent gets the request back with the command and the part Shield couldn't
resolve quoted, and is told to run the inner command first. The user isn't
prompted. This applies to \`cat\`, \`head\`, \`tail\` and \`wc\`, and to variables and
wildcards Shield can't resolve.

A search such as \`find $FOLDER -type f\`, which was denied, is explained the same
way. Policy previews show Ask for these requests.

The advice about rotating logs is only shown for \`tail -F\`, \`--retry\` and
\`--follow\`. \`wc --files0-from\` has its own.

## Options after the files in diff

\`diff FILE1 FILE2 --brief\` is decided like \`diff --brief FILE1 FILE2\`. It was
denied, because Shield took the option for a third file that doesn't exist. Every
file is still checked. With the option last, a file outside the approved folders
asks instead of being denied. After \`--\`, every word is a file.

${perlGuide}
Everything else follows [0.21.29](../0.21.29/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-deletions.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await findDeletionsPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
