// Baseline 0.21.29: decide `mkdir` and `cp` by their folders instead of a short
// list of options, for issue #111, and allow sed blocks, for issue #117. The sed
// rules are in sed-scripts.mjs. For issue #118, gate-help.mjs stops
// `gate discard --help` asking as a policy change. find-newer-searches.mjs
// follows Shield 0.94.0, which checks the file `find -newer` names.
//
// `mkdir` accepted only `-p`, and `cp` only `-i`, `-n` and `-v`, so
// `mkdir -m 700 build/acme` and every recursive copy were denied, also inside
// the project. Shield's own model of these commands stops at the same options
// and never clears a recursive copy, so listing more of them would not help.
// The new rules check the folders a command names instead.
//
// `copy-cp` keeps Shield's model for the options it covers, because that also
// follows a link already in the destination folder.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, regex, shell, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {newerRule, updateNewerAdvice, withNewerSearches} from './find-newer-searches.mjs';
import {addedPolicyRules, changedPolicyRules, exemptGateHelp} from './gate-help.mjs';
import {addedSedRules, changedSedRules, sedCases, updateSedRules} from './sed-scripts.mjs';

export const version = '0.21.29';
export const previous = packDirectory('baseline', '0.21.28');
export const directory = packDirectory('baseline', version);

const [mkdir, copy] = ['write-mkdir', 'copy-cp'];
const unparsed = 'review-unparsed-known';
const copyRuleIds = ['copy-cp-options', 'copy-cp-options-many', 'review-cp'];
export const changedRules = [copy, mkdir, unparsed, newerRule, ...changedSedRules, ...changedPolicyRules];
export const addedRules = [...copyRuleIds, ...addedSedRules, ...addedPolicyRules];
export const addedCapabilities = ['argument-path-indices-v1'];

const modeled = ['-i', '-n', '-v', '-f'];
// Options that keep the last path as the destination and don't read through
// links below a source. Others ask: `-t` names the destination first, `-L` and
// `-H` follow links, `--parents` appends a source path that can hold `..`, and
// `-l` and `-s` link instead of copying.
const others = ['-R', '-r', '-a', '-p', '-c', '-d', '-P', '-T', '-u', '-X', '-x', '-N', '--recursive', '--archive', '--force',
  '--interactive', '--no-clobber', '--verbose', '--no-dereference', '--no-target-directory', '--one-file-system',
  '--remove-destination', '--strip-trailing-slashes'];
const optionalValues = ['--preserve', '--no-preserve', '--reflink', '--sparse', '--update'];
const paths = (min, max) => ({match: regex('(?s).+'), min, max});
const copyOptions = operands => ({kind: 'options', prefix: [], flags: [...modeled, ...others], values: [], optional_values: optionalValues,
  operands, require_any: [...others, ...optionalValues]});

function createFolders(rule) {
  const {within, exclude, match} = rule.requirements.targets.all;
  rule.requirements = {arguments: {kind: 'any'}, argument_paths: {
    // Every word that isn't an option or a mode is a folder to check.
    grammar: {kind: 'options', prefix: [], flags: ['-p', '-v'], values: ['-m', '--mode'], operands: true, unknown_options: 'skip'},
    operands: {path: {within, exclude, match}}}};
  rule.on_unmet.alternatives = ['Use mkdir [OPTIONS] PATH... with every folder inside the project or another approved write folder.'];
}

/** Copies with other options, in two forms: one source, and several. */
function copyRules({conditions: {executable}, requirements: {targets}}) {
  const [source, folder] = targets.map(({all}) => all);
  // Agent settings and `.env` as well, since a folder can bring its own.
  const destination = {...folder, exclude: [...folder.exclude, ...writable.path.exclude]};
  const form = (id, operands, sources, destinations) => structuredClone({id, decision: 'allow',
    reason: 'Copy approved readable files into an approved writable folder.',
    conditions: {domain: 'argv', executable, arguments: copyOptions(operands),
      argument_paths: {grammar: copyOptions(operands), ...sources, operands: {path: source, recursive: true}}},
    requirements: {argument_paths: {grammar: copyOptions(operands), ...destinations, operands: {path: destination, recursive: true}}},
    on_unmet: {decision: 'ask', message: copyAdvice}});
  // Rules can select an operand by position but not the last one, so several
  // sources must all be in folders the destination could be in.
  return [form(copyRuleIds[0], paths(2, 2), {operand_indices: [0]}, {operand_indices: [1]}),
    form(copyRuleIds[1], paths(3, 256), {}, {})];
}
const copyAdvice = 'Copy into a named folder below the project or another approved write folder. Name the destination last, without -t, and leave out options that follow links, such as -L.';

export async function copyOptionsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.capabilities = [...pack.capabilities, ...addedCapabilities].sort();
  createFolders(findEntry(pack.rules, mkdir));
  const known = findEntry(pack.rules, copy);
  const {executable} = known.conditions;
  pack.rules.push(...copyRules(known), {id: copyRuleIds[2], conditions: {domain: 'argv', executable: structuredClone(executable), arguments: {kind: 'any'}},
    decision: 'ask', fallback: true, reason: 'Baseline could not check what this copy reads or replaces.', guidance: {message: copyAdvice}});
  known.conditions.arguments = {kind: 'options', prefix: [], flags: modeled, values: [], operands: true};
  known.requirements.arguments.flags = modeled;
  const review = findEntry(pack.rules, unparsed).conditions.executable;
  review.one_of = review.one_of.filter(name => !executable.one_of.includes(name));
  updateSedRules(pack.rules);
  exemptGateHelp(pack.rules);
  updateNewerAdvice(pack.rules);
  return pack;
}

/** The command index, with the new rules beside `copy-cp`. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands)
    command.rule_ids = command.rule_ids.flatMap(id => id === copy ? [id, ...copyRuleIds] : id === 'review-sed' ? [id, ...addedSedRules] : [id]);
  return `${JSON.stringify(index, null, 2)}\n`;
}

const named = (prefix, rows) => rows.map(([name, request, expected]) => ({name: `${prefix}-${name}`, ...request, expected}));
/** Independent expected decisions, run from the registry's root. */
export const copyOptionCases = {schema_version: 2, cases: [
  ...named('mkdir', bothForms([
    ['plain', 'mkdir -p build/acme/data', 'allow'],
    ['mode', 'mkdir -p -m 700 build/acme/data', 'allow'],
    ['mode-attached', 'mkdir -m700 build/acme', 'allow'],
    ['mode-cluster', 'mkdir -pm 700 build/acme', 'allow'],
    ['mode-long', 'mkdir --mode=700 --parents build/acme', 'allow'],
    ['verbose', 'mkdir -pv build/acme', 'allow'],
    ['mode-outside', 'mkdir -m 700 /outside/acme', 'deny'],
    ['mode-second-outside', 'mkdir -m 700 build/acme /outside/acme', 'deny'],
    ['mode-climbing', 'mkdir -m 700 build/../../acme', 'deny'],
    ['mode-git', 'mkdir -m 700 .git/acme', 'deny'],
    ['mode-shield', 'mkdir -m 700 .shield/review/acme', 'deny'],
    ['outside', 'mkdir -p /outside/acme', 'deny'],
  ])),
  ...named('copy', bothForms([
    ['file', 'cp README.md build/README.md', 'allow'],
    ['force', 'cp -f README.md build/README.md', 'allow'],
    ['recursive', 'cp -R docs build/docs', 'allow'],
    ['recursive-lower', 'cp -r docs build/docs', 'allow'],
    ['recursive-long', 'cp --recursive docs build/docs', 'allow'],
    ['clone-recursive', 'cp -cR docs build/docs', 'allow'],
    ['archive', 'cp -a docs build/docs', 'allow'],
    ['preserve', 'cp -p README.md build/README.md', 'allow'],
    ['clone', 'cp -c README.md build/README.md', 'allow'],
    ['reflink', 'cp --reflink=auto README.md build/README.md', 'allow'],
    ['several', 'cp -Rp docs src build/acme', 'allow'],
    ['outside', 'cp README.md /outside/README.md', 'deny'],
    ['recursive-outside', 'cp -R docs /outside/docs', 'ask'],
    ['recursive-climbing', 'cp -R docs build/../../docs', 'ask'],
    ['recursive-from-outside', 'cp -R /outside/docs build/docs', 'ask'],
    ['several-outside', 'cp -R docs src /outside', 'ask'],
    ['several-from-outside', 'cp -R docs /outside/src build', 'ask'],
    // The copy could replace the project's Git and Shield folders.
    ['recursive-into-root', 'cp -R docs .', 'ask'],
    ['recursive-from-root', 'cp -R . build/copy', 'ask'],
    ['recursive-git', 'cp -R docs .git/hooks', 'ask'],
    ['preserve-git', 'cp -p README.md .git/config', 'ask'],
    ['recursive-agent-settings', 'cp -R docs/. .claude', 'ask'],
    ['preserve-environment', 'cp -p README.md .env', 'ask'],
    ['recursive-secrets', 'cp -R .ssh build/keys', 'ask'],
    ['follow-links', 'cp -RL docs build/docs', 'ask'],
    ['follow-named-links', 'cp -RH docs build/docs', 'ask'],
    ['target-folder', 'cp -t /outside README.md', 'ask'],
    ['target-folder-cluster', 'cp -vt /outside README.md LICENSE', 'ask'],
    ['target-folder-long', 'cp --target-directory=/outside README.md LICENSE', 'ask'],
    ['target-folder-abbreviated', 'cp --targ=/outside README.md LICENSE', 'ask'],
    ['source-path', 'cp --parents ../docs/README.md build/acme', 'ask'],
    ['one-path', 'cp -R docs', 'ask'],
  ])),
  ...named('copy', [
    ['after-build', shell('cargo test; mkdir -m 700 build/acme && cp -R docs build/acme'), 'allow'],
    ['from-folder', shell('cd docs && cp -R . ../build/docs'), 'allow'],
  ]),
  // Searches from issue #110, which Shield 0.93.0 allows and no case covered.
  ...named('grep', [
    ['file-wildcard', shell('grep -rn "Acme" README.md docs/*.md'), 'allow'],
    ['include-filter', shell('grep -rnE "Acme" src --include=*.mjs --exclude-dir=target'), 'allow'],
    ['quoted-filter-after-build', shell("cargo test; grep -rnE 'Acme' src --include='*.mjs' --exclude-dir=target"), 'allow'],
    ['wildcard-outside', shell('grep -n Acme ../*.md'), 'deny'],
  ]),
  ...sedCases,
]};

export const caseFiles = async () => [...withNewerSearches(await retainedCases(previous, [])), copyOptionCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Baseline permissions ${version}

\`mkdir\` and \`cp\` are decided by the folders they use, not by a short list of
options. Folders and files inside the project or another approved folder need
no approval:

| Request | 0.21.28 | ${version} |
| --- | --- | --- |
| \`mkdir -p -m 700 build/acme\`, \`mkdir -pv build/acme\` | Deny | Allow |
| \`cp -R docs build/docs\`, also \`-r\`, \`-a\`, \`-p\`, \`-c\` and \`-f\` | Deny | Allow |
| \`cp -R docs .\` or \`cp -R . build/copy\` | Deny | Ask |
| \`cp -R docs /outside\` | Deny | Ask |
| \`cp\` with another option, such as \`-L\`, \`-H\`, \`-t FOLDER\` or \`--parents\` | Deny | Ask |

\`mkdir\` outside the approved folders, in \`.git\` or in Shield's own folders is
still denied, as is a plain \`cp\` there.

## Copies that ask

A \`cp\` with only \`-f\`, \`-i\`, \`-n\` or \`-v\` is decided as before. With any
other option in the table, it asks when:

- the destination is or holds \`.git\`, \`.shield\`, \`.env\`, \`.mcp.json\` or agent
  settings such as \`.claude\`. The project's root does, so copy into a named
  folder;
- the source is or could hold credentials, such as \`.ssh\` or the project's
  root;
- there are several sources and one is outside the approved write folders.

Shield checks the destination you name. If that folder already holds a link with
the same name as a copied file, \`cp\` writes where the link points, and Shield
doesn't see it. A \`cp\` decided as before does check that link.

## Sed blocks

\`sed\` scripts can use \`{…}\` blocks and commands without arguments, such as
\`n\`, \`N\` and \`q\`. This edits the line after a match without a prompt:

\`\`\`sh
sed -i '' '/^name = "acme"$/{n;s/1.0.0/1.0.1/;}' Cargo.lock
\`\`\`

On Linux, write \`sed --in-place SCRIPT FILE\`. Files outside the approved
folders, in \`.git\` or holding credentials are denied, as for other scripts.
These ask:

- a block that names a file with \`r\`, \`w\` or the \`w\` flag, or runs a program
  with \`e\`;
- a block with the GNU spelling \`sed -i SCRIPT FILE\`, which macOS reads as a
  backup suffix and another script;
- any script, with or without a block, whose pattern holds its own delimiter
  inside brackets, such as \`s/[/]/-/\`. macOS and Linux read these
  differently, and some were allowed before. Use another delimiter:
  \`s|[/]|-|\`.

## Gate help

\`gate discard --help\` and \`gate discard -h\` no longer ask as a change to
Shield's policy files. Discarding the whole checkout or a policy file still asks.

## Searches by another file's age

With Shield 0.94.0 or later, \`find docs -newer package.json\` needs no approval,
also with \`-anewer\`, \`-cnewer\` and \`-newermm\`. Comparing with a file outside
the approved folders or in \`.ssh\` is still denied, as is every such search with
an earlier Shield.

Everything else follows [0.21.28](../0.21.28/README.md).

Regenerate with \`npm run build:pack -- baseline\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-copy-options.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await copyOptionsPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
