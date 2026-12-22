// Git 0.14.1: allow Git's built-in help. 0.14.0 had no help rules, so a help
// request took the decision of the command it describes, and
// `git reflog show --help` or `git clean --help` asked.
//
// Each form is matched whole, because a help flag is not always Git's own:
// `git submodule foreach ls --help` runs `ls` in every submodule, and
// `git bisect run` takes the words after it as a program.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {helpCases} from './help-cases.mjs';

export const previous = packDirectory('git', '0.14.0');
export const version = '0.14.1';
export const directory = packDirectory('git', version);

// Commands whose subcommands parse their own options, so a help flag right
// after the subcommand prints usage. `bisect` is left out for `bisect run`.
export const groups = ['bundle', 'commit-graph', 'config', 'hook', 'maintenance', 'multi-pack-index', 'notes',
  'reflog', 'refs', 'remote', 'rerere', 'sparse-checkout', 'stash', 'submodule', 'worktree'];

// Commands that otherwise ask and print usage for a lone `-h`.
export const shortHelp = ['checkout-index', 'clean', 'difftool', 'fast-import', 'for-each-repo', 'gc', 'hook',
  'index-pack', 'maintenance', 'multi-pack-index', 'pack-objects', 'pack-refs', 'prune', 'prune-packed',
  'read-tree', 'reflog', 'repack', 'replace', 'restore', 'unpack-objects', 'update-ref', 'update-server-info'];

const word = {regex: '[a-z][a-z0-9-]*'};
const reason = 'Print built-in Git help.';
const rule = (id, args) => ({id, conditions: {domain: 'argv', executable: 'git', arguments: args},
  reason, decision: 'allow', invocation: 'git'});
const whole = prefix => ({kind: 'sequence', prefix, rest: {kind: 'none'}});

export const helpRules = [
  rule('help-exact', {kind: 'exact', values: ['--help']}),
  rule('help-exact-short', {kind: 'exact', values: ['-h']}),
  // Git turns `git COMMAND --help` into `git help COMMAND` before it looks the
  // command up, so this holds for every command and alias.
  rule('help-command', whole([word, '--help'])),
  rule('help-command-short', whole([{one_of: shortHelp}, '-h'])),
  rule('help-subcommand', whole([{one_of: groups}, word, {one_of: ['--help', '-h']}])),
  // `--web` opens a browser and keeps its review.
  rule('help-topic', {kind: 'sequence', prefix: ['help'], rest: {kind: 'each', min: 0, max: 4,
    match: {regex: '[A-Za-z0-9][A-Za-z0-9._-]*|-a|--all|-g|--guides|-c|--config|-m|--man|--no-verbose|--no-aliases|--no-external-commands|--user-interfaces|--developer-interfaces'}}}),
];

export async function helpPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  // This rule scanned every word after `reflog`, so it outranked the help rules
  // and asked for `git reflog show expire`, which reads a ref of that name. Git
  // takes the subcommand only as the first word; other unlisted reflog forms
  // still ask through `reviewed-administration`.
  const destruction = pack.rules.find(entry => entry.id === 'reflog-destruction');
  if (destruction?.conditions.arguments.kind !== 'risk_tokens') throw Error('Git reflog-destruction changed');
  destruction.conditions.arguments = {kind: 'prefix', values: ['reflog', {one_of: destruction.conditions.arguments.any_of}]};
  pack.rules.push(...structuredClone(helpRules));
  return pack;
}

/** The retained fixtures, then the help cases. */
export async function caseFiles() {
  return [...await caseDocuments(previous), helpCases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# Git permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Git's built-in help is Allow. In 0.14.0 a help request took the decision of the
command it describes, so help for commands that ask also asked.

| Request | 0.14.0 | 0.14.1 |
| --- | --- | --- |
| \`git --help\`, \`git -h\` | Ask | Allow |
| \`git COMMAND --help\`, such as \`git clean --help\` | The command's decision | Allow |
| \`git GROUP SUBCOMMAND --help\` or \`-h\`, such as \`git reflog show --help\` | The command's decision | Allow |
| \`git COMMAND -h\` for a reviewed command, such as \`git gc -h\` | Ask | Allow |
| \`git help\`, \`git help reflog\`, \`git help --all\` | Ask | Allow |
| \`git help --web\`, which opens a browser | Ask | Ask |
| \`git reflog show expire\`, which reads a ref named like a subcommand | Ask | Allow |
| \`git reflog delete\`, \`drop\` and \`expire\` | Ask | Ask |

The help flag must come right after the command or subcommand and end the
request. Anything else keeps the command's decision, because the flag can belong
to another program: \`git submodule foreach ls --help\` runs \`ls\` in every
submodule, and \`git bisect run make --help\` runs \`make\`. Both still ask.

\`GROUP\` is one of ${groups.map(name => `\`${name}\``).join(', ')}.

Everything else carries forward from [0.14.0](../0.14.0/README.md).

Regenerate with \`npm run build:pack -- git\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/git/git-help.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await helpPack(), cases: await caseFiles(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
