// Node 0.8.2: allow Commitlint after the manager's own folder option, as in
// `yarn --cwd DIR commitlint`, for issue #126.
//
// `yarn-folder-scripts` leaves out the names of tools that have their own rules,
// and Commitlint's rules expect `commitlint` as the first word. Shield would
// read the command as `yarn commitlint` run from DIR, but only when no regular
// rule decides it as written, and `manager-unlisted-review` does. That rule has
// to stay: many rules, such as the one for scripts, don't check the folder.
//
// The new rule takes the options and paths that `yarn commitlint --cwd DIR`
// accepts, and the folders that `yarn-folder-scripts` accepts.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.8.2';
export const previous = packDirectory('node', '0.8.1');
export const directory = packDirectory('node', version);

const known = 'ecosystem-manager-commitlint-cwd';
export const addedRules = ['ecosystem-manager-commitlint-folder'];
const folderOptions = ['--cwd', '--dir', '-C'];

function folderRule(rules) {
  const {conditions, requirements} = structuredClone(findEntry(rules, known));
  const {'--cwd': folder} = structuredClone(findEntry(rules, 'yarn-folder-scripts').requirements.argument_paths.options);
  // Commitlint's own --cwd and -d are left out, so with them it still asks.
  const {require_all, forbid, values, ...grammar} = conditions.arguments;
  const [{match}] = values;
  const args = {...grammar, flags: [...grammar.flags, '--help', '-h', '--version', '-v'],
    leading: {flags: [], values: folderOptions.map(name => ({name, match, repeat: 'forbid'})), short_clusters: false, short_attached: false},
    values: values.filter(({name}) => !['--cwd', '-d'].includes(name)), require_any: folderOptions};
  const {'--cwd': _, ...paths} = requirements.argument_paths.options;
  return {id: addedRules[0], decision: 'allow', reason: 'Run Commitlint in the named package folder.',
    conditions: {domain: 'argv', executable: conditions.executable, arguments: args},
    requirements: {argument_paths: {grammar: structuredClone(args),
      options: {...Object.fromEntries(folderOptions.map(name => [name, structuredClone(folder)])), ...paths}}},
    on_unmet: {decision: 'ask', message: 'Run Commitlint in a folder inside the project or another approved write folder, with absolute configuration and message paths in approved folders.'}};
}

export async function commitlintFolderPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.rules.push(folderRule(pack.rules));
  return pack;
}

/** The command index, listing the new rule beside the rules for its command. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) {
    const at = command.rule_ids.indexOf(known);
    if (at >= 0) command.rule_ids.splice(at + 1, 0, ...addedRules);
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

const rows = [
  ['yarn', 'yarn --cwd packs commitlint', 'allow'],
  ['yarn-equals', 'yarn --cwd=packs commitlint', 'allow'],
  ['yarnpkg', 'yarnpkg --cwd packs commitlint', 'allow'],
  ['pnpm', 'pnpm --dir packs commitlint', 'allow'],
  ['pnpm-short', 'pnpm -C packs commitlint', 'allow'],
  ['history', 'yarn --cwd packs commitlint --from HEAD~3 --to HEAD --verbose', 'allow'],
  ['last', 'yarn --cwd packs commitlint --last', 'allow'],
  ['help', 'yarn --cwd packs commitlint --help', 'allow'],
  ['script', 'yarn --cwd packs run commitlint', 'allow'],
  ['plain', 'yarn commitlint', 'allow'],
  ['outside', 'yarn --cwd /outside/acme commitlint', 'ask'],
  ['climbing', 'yarn --cwd ../acme commitlint', 'ask'],
  ['pnpm-outside', 'pnpm --dir /outside/acme commitlint', 'ask'],
  ['git', 'yarn --cwd .git commitlint', 'ask'],
  ['shield', 'yarn --cwd .shield commitlint', 'ask'],
  ['agent-settings', 'yarn --cwd .claude commitlint', 'ask'],
  ['repeated', 'yarn --cwd /outside/acme --cwd packs commitlint', 'ask'],
  ['two-folders', 'yarn --cwd packs commitlint --cwd /outside/acme', 'ask'],
  ['two-folders-short', 'yarn --cwd packs commitlint -d /outside/acme', 'ask'],
  ['configuration-outside', 'yarn --cwd packs commitlint --config /outside/commitlint.config.mjs', 'ask'],
  // Commitlint reads these from the folder, and Shield from the project.
  ['configuration-relative', 'yarn --cwd packs commitlint --config ../commitlint.config.mjs', 'ask'],
  ['message-relative', 'yarn --cwd packs commitlint --edit acme.txt', 'ask'],
  // These load a module or change what Git runs.
  ['extends', 'yarn --cwd packs commitlint --extends @acme/commitlint-config', 'ask'],
  ['formatter', 'yarn --cwd packs commitlint --format ./acme.mjs', 'ask'],
  ['git-options', 'yarn --cwd packs commitlint --git-log-args --all', 'ask'],
  ['operand', 'yarn --cwd packs commitlint acme.txt', 'ask'],
];
/** Independent expected decisions, run from the registry's root. */
export const commitlintFolderCases = {schema_version: 2, cases: [
  ...bothForms(rows).map(([name, request, expected]) => ({name: `commitlint-folder-${name}`, ...request, expected})),
  {name: 'commitlint-folder-variable', ...shell('yarn --cwd $ACME commitlint'), expected: 'ask'},
]};
/** The reported form. Baseline decides `echo`, so it needs both packs. */
export const pipedMessageCase = {name: 'commitlint-folder-message',
  ...shell('echo "fix(acme): Example subject" | yarn --cwd packs commitlint'), expected: 'allow'};

export const caseFiles = async () => [...await retainedCases(previous, []), commitlintFolderCases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Node permissions ${version}

Commitlint no longer asks when the package manager selects its folder:

\`\`\`sh
echo "fix(acme): Example subject" | yarn --cwd packages/api commitlint
yarn --cwd packages/api commitlint --from HEAD~3 --to HEAD
pnpm --dir packages/api commitlint --last
\`\`\`

The folder must be in the project or another approved write folder, as for
\`yarn --cwd FOLDER run NAME\`. These still ask:

- a folder outside the approved ones, or a protected one such as \`.git\`,
  \`.shield\` or \`.claude\`;
- \`--config\` and \`--edit\` with a relative path, which Commitlint reads from the
  named folder, or with a path outside the approved folders;
- options that load a module or change what Git runs, such as \`--extends\`,
  \`--format\` and \`--git-log-args\`, and Commitlint's own \`--cwd\` as well.

Everything else follows [0.8.1](../0.8.1/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-folder.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await commitlintFolderPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
