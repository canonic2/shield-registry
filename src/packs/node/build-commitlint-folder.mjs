// Node 0.8.2: allow Commitlint after the manager's own folder option, as in
// `yarn --cwd DIR commitlint`, for issue #126. Allow `oxfmt --stdin-filepath`,
// for issue #131, ESLint patterns below a folder, for issue #136, and Knip's own
// reporters, for issue #137.
//
// `yarn-folder-scripts` leaves out the names of tools that have their own rules,
// and Commitlint's rules expect `commitlint` as the first word. Shield would
// read the command as `yarn commitlint` run from DIR, but only when no regular
// rule decides it as written, and `manager-unlisted-review` does. That rule has
// to stay: many rules, such as the one for scripts, don't check the folder.
//
// The new rule takes the options and paths that `yarn commitlint --cwd DIR`
// accepts, and the folders that `yarn-folder-scripts` accepts.
//
// `oxfmt --stdin-filepath PATH` formats standard input to standard output. PATH
// only selects the parser and the configuration, so it's checked like any other
// path, and the review of risky options leaves out this one form.
//
// ESLint expands a quoted pattern such as `src/{a,b}/**/*.ts` itself. Shield
// checks the pattern as a path, which covers the folder it starts with, and
// compares the resolved text. Resolving can hide a `..` inside braces or a
// missing folder, so another check reads each word as written. It skips words
// with a colon, such as a rule's settings, which a pattern can't have.
//
// Knip loads any reporter it doesn't know from a file or package.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {bothForms, regex, shell} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.8.2';
export const previous = packDirectory('node', '0.8.1');
export const directory = packDirectory('node', version);

const known = 'ecosystem-manager-commitlint-cwd';
export const addedRules = ['ecosystem-manager-commitlint-folder'];
const stdinFile = '--stdin-filepath';
const oxfmt = ['ecosystem-direct-oxfmt', 'ecosystem-manager-oxfmt'];
const eslint = ['ecosystem-direct-eslint', 'ecosystem-manager-eslint'];
const knip = ['ecosystem-direct-knip', 'ecosystem-manager-knip'];
export const changedRules = [...oxfmt, ...eslint, ...knip].flatMap(id => [`${id}-effects`, `${id}-project-0`]);
// https://knip.dev/reference/cli
const reporters = ['symbols', 'compact', 'codeowners', 'cycles', 'json', 'codeclimate', 'markdown', 'disclosure', 'github-actions', 'sarif'];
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

function allowStandardInput(rules, id) {
  const project = findEntry(rules, `${id}-project-0`);
  const {grammar, options} = project.requirements.argument_paths;
  options[stdinFile] = structuredClone(options['--config']);
  const value = {name: stdinFile, match: options[stdinFile].path.match, repeat: 'forbid'};
  for (const entry of [project.conditions.arguments, grammar]) entry.values = [...entry.values, structuredClone(value)];
  // With any other option or a file to format, it still asks.
  findEntry(rules, `${id}-effects`).conditions.arguments.except_options = [{kind: 'options', prefix: [...grammar.prefix], flags: [],
    values: [structuredClone(value)], operands: false, short_clusters: false, short_attached: false, long_equals: true, require_all: [stdinFile]}];
}

function allowPatterns(rules, id) {
  const {path} = findEntry(rules, `${id}-project-0`).requirements.argument_paths.operands;
  const literal = path.match.regex;
  const folder = String.raw`[^/*?\[\]{}!,:\r\n]+/`;
  // No choice in braces is empty or starts with a dot, so none makes a `..`.
  const part = String.raw`[^./{},:!()\[\]\\\r\n][^/{},:!()\[\]\\\r\n]*`;
  const choice = `${part}(?:/${part})*`;
  const pattern = String.raw`(?:[^{},:!()\[\]\\\r\n]|\{${choice}(?:,${choice})*\}|\[[^./{},:!()\[\]\\\r\n]+\])+`;
  path.match = regex(`${literal}|(?:${folder})+${pattern}`);
  findEntry(rules, `${id}-effects`).conditions.arguments.any_of.push(
    // A `..` before or after a pattern, no plain folder first, or an absolute one.
    regex(String.raw`(?:[^-:][^:]*)?(?:\.\.[^:]*[*?\[{]|[*?\[{][^:]*\.\.)[^:]*|(?:\.?/)*(?:[^-/:][^/:]*)?[*?\[{][^:]*|[/~][^:]*[*?\[{][^:]*`));
}

function allowReporters(rules, id) {
  const project = findEntry(rules, `${id}-project-0`);
  // Any other value leaves the request to the review of unlisted forms.
  for (const entry of [project.conditions.arguments, project.requirements.argument_paths.grammar])
    entry.values = [...entry.values, {name: '--reporter', match: {one_of: reporters}}];
  const [options] = findEntry(rules, `${id}-effects`).conditions.arguments.any_of;
  const reporter = '|--reporter(?:[=.].*)?|';
  if (options.regex.split(reporter).length !== 2) throw Error(`${id} has no review of --reporter`);
  options.regex = options.regex.replace(reporter, '|--reporter[.].*|');
}

export async function commitlintFolderPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.rules.push(folderRule(pack.rules));
  for (const id of oxfmt) allowStandardInput(pack.rules, id);
  for (const id of eslint) allowPatterns(pack.rules, id);
  for (const id of knip) allowReporters(pack.rules, id);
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
const formatRows = [
  ['yarn', 'yarn oxfmt --stdin-filepath src/main.mjs', 'allow'],
  ['pnpm', 'pnpm oxfmt --stdin-filepath src/main.mjs', 'allow'],
  ['direct', 'oxfmt --stdin-filepath src/main.mjs', 'allow'],
  ['attached', 'yarn oxfmt --stdin-filepath=src/main.mjs', 'allow'],
  // The path only names a parser, so the file doesn't have to exist.
  ['new-file', 'yarn oxfmt --stdin-filepath src/acme.ts', 'allow'],
  ['check', 'yarn oxfmt --check src/main.mjs', 'allow'],
  ['outside', 'yarn oxfmt --stdin-filepath /outside/acme.ts', 'ask'],
  ['outside-direct', 'oxfmt --stdin-filepath /outside/acme.ts', 'ask'],
  ['outside-attached', 'yarn oxfmt --stdin-filepath=/outside/acme.ts', 'ask'],
  ['climbing', 'yarn oxfmt --stdin-filepath ../acme/acme.ts', 'ask'],
  ['protected', 'yarn oxfmt --stdin-filepath .claude/acme.ts', 'ask'],
  ['repeated', 'yarn oxfmt --stdin-filepath src/main.mjs --stdin-filepath /outside/acme.ts', 'ask'],
  ['write', 'yarn oxfmt --stdin-filepath src/main.mjs --write', 'ask'],
  ['write-first', 'yarn oxfmt --write --stdin-filepath src/main.mjs', 'ask'],
  ['write-direct', 'oxfmt --write --stdin-filepath src/main.mjs', 'ask'],
  ['file', 'yarn oxfmt --stdin-filepath src/main.mjs README.md', 'ask'],
  ['configuration', 'yarn oxfmt --stdin-filepath src/main.mjs --config package.json', 'ask'],
  ['configuration-outside', 'yarn oxfmt --stdin-filepath src/main.mjs --config /outside/oxfmt.json', 'ask'],
  ['server', 'yarn oxfmt --stdin-filepath src/main.mjs --lsp', 'ask'],
  ['no-path', 'yarn oxfmt --stdin-filepath', 'ask'],
];
// Quoted in the shell form, so ESLint expands them. Each has one operand.
const patternRows = [
  ['choices', 'src/packs/{node,git}/**/*.mjs', 'allow'],
  ['folder', 'src/packs/node/**/*.mjs', 'allow'],
  ['one-level', 'src/*.mjs', 'allow'],
  ['extensions', 'src/**/*.{js,mjs,test.mjs}', 'allow'],
  ['nested-choices', 'src/{packs/node,registry}/**', 'allow'],
  ['class', 'src/packs/[a-n]*/*.mjs', 'allow'],
  ['dotted', './src/**/*.mjs', 'allow'],
  ['literal', 'src/packs', 'allow'],
  ['no-folder', '**/*.mjs', 'ask'],
  ['no-folder-dotted', './**/*.mjs', 'ask'],
  ['no-folder-climbing', 'src/../**/*.mjs', 'ask'],
  ['folder-choices', '{src,../acme}/**', 'ask'],
  ['folder-choices-inside', '{src,tests}/**', 'ask'],
  ['folder-pattern', 's*/**/*.mjs', 'ask'],
  ['outside', '/outside/acme/**/*.mjs', 'ask'],
  ['climbing', '../acme/**/*.mjs', 'ask'],
  ['climbing-later', 'src/**/../../../acme/*.mjs', 'ask'],
  ['climbing-choice', 'src/{packs,../../acme}/**', 'ask'],
  // Resolved as a path, this looks like src/{a/b/c/d/x}/**.
  ['climbing-choice-hidden', 'src/{a/b/c/d/e,../../x}/**', 'ask'],
  ['climbing-choice-parts', 'src/{.,packs}./**', 'ask'],
  ['climbing-choice-empty', 'src/.{,x}./**', 'ask'],
  ['negated', '!src/packs/**', 'ask'],
  ['negated-later', 'src/!(packs)/**', 'ask'],
  ['git', '.git/**/*.mjs', 'ask'],
  ['agent-settings', '.claude/**/*.mjs', 'ask'],
  ['shield', '.shield/{review,cache}/**', 'ask'],
];
const eslintRows = [['yarn', ['yarn', 'eslint']], ['direct', ['eslint']]].flatMap(([form, command]) => patternRows.flatMap(([name, pattern, expected]) => [
  [`${form}-${name}`, {argv: [...command, pattern]}, expected],
  [`${form}-${name}-shell`, shell(`${command.join(' ')} "${pattern.replace('!', "\"'!'\"")}"`), expected]]));
const reporterRows = [
  ['reported', 'yarn knip --include exports,types --include-entry-exports --reporter compact', 'allow'],
  ['attached', 'yarn knip --reporter=json', 'allow'],
  ['pnpm', 'pnpm knip --reporter markdown', 'allow'],
  ['direct', 'knip --reporter github-actions', 'allow'],
  ['several', 'yarn knip --reporter symbols --reporter sarif', 'allow'],
  ['configuration', 'yarn knip --config package.json --reporter codeowners', 'allow'],
  ['file', 'yarn knip --reporter ./tools/acme.js', 'ask'],
  ['file-attached', 'yarn knip --reporter=./tools/acme.js', 'ask'],
  ['file-direct', 'knip --reporter ./tools/acme.js', 'ask'],
  ['package', 'yarn knip --reporter @acme/reporter', 'ask'],
  ['package-name', 'yarn knip --reporter acme', 'ask'],
  ['name-start', 'yarn knip --reporter compact-acme', 'ask'],
  ['second', 'yarn knip --reporter compact --reporter ./tools/acme.js', 'ask'],
  ['first', 'yarn knip --reporter acme --reporter compact', 'ask'],
  ['missing', 'yarn knip --reporter', 'ask'],
  ['options', 'yarn knip --reporter codeowners --reporter-options {}', 'ask'],
  ['output', 'yarn knip --reporter json --output-file json=/outside/acme.json', 'ask'],
  ['preprocessor', 'yarn knip --reporter compact --preprocessor ./tools/acme.js', 'ask'],
  ['configuration-outside', 'yarn knip --reporter compact --config /outside/knip.json', 'ask'],
];
/** Independent expected decisions, run from the registry's root. */
export const commitlintFolderCases = {schema_version: 2, cases: [
  ...bothForms(formatRows).map(([name, request, expected]) => ({name: `oxfmt-stdin-${name}`, ...request, expected})),
  ...eslintRows.map(([name, request, expected]) => ({name: `eslint-pattern-${name}`, ...request, expected})),
  ...bothForms(reporterRows).map(([name, request, expected]) => ({name: `knip-reporter-${name}`, ...request, expected})),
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

## Formatting standard input with Oxfmt

\`oxfmt --stdin-filepath FILE\` no longer asks. It prints the formatted text and
changes no file, so an agent can preview a change:

\`\`\`sh
yarn oxfmt --stdin-filepath src/app.ts < src/app.ts | diff src/app.ts -
\`\`\`

The path must be in the project and outside protected folders. With any other
option, such as \`--write\` or \`--config\`, or with a file to format, it still
asks. Writing the output to a file is decided as a file write.

## Quoted patterns with ESLint

A quoted pattern no longer asks when it starts with a folder in the project:

\`\`\`sh
yarn eslint "src/modules/{alpha,beta}/**/*.ts"
\`\`\`

These still ask: a pattern with no plain folder first, such as \`**/*.ts\` or
\`{src,tests}/**\`, one that starts in a protected folder or outside the project,
one with \`..\` anywhere, and a negated one.

## Knip's reporters

\`knip --reporter NAME\` no longer asks for the reporters Knip includes:
\`symbols\`, \`compact\`, \`codeowners\`, \`cycles\`, \`json\`, \`codeclimate\`,
\`markdown\`, \`disclosure\`, \`github-actions\` and \`sarif\`. Knip loads any other
name from a file or package, so it still asks, as \`--reporter-options\` does.

Everything else follows [0.8.1](../0.8.1/README.md).

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-folder.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await commitlintFolderPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
