// Rust 0.3.0: let settings decide whether installing Cargo tools and publishing
// crates ask, and allow `cargo clean`, whose target folder is already checked.
//
// Cargo's fallback allows too, so aliases such as `cargo xtask` and plugins run
// like `cargo run`, which already runs project code. It checks the working
// folder and every word as a path, and named rules ask for the known risks it
// used to catch.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {contains, option, outsideValue, regex, readable, rule, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('rust', '0.2.15');
export const version = '0.3.0';
export const directory = packDirectory('rust', version);
export const settings = pickSettings('tool_installs', 'package_publishing');

// Cargo directly, through `+TOOLCHAIN` and `rustup run`, and each again for
// the executables a project names in its settings.
const families = operation => ['', 'toolchain-', 'rustup-run-', 'local-', 'local-toolchain-', 'local-rustup-run-']
  .flatMap(prefix => ['', '-target-file'].map(suffix => `${prefix}cargo-${operation}${suffix}`));
const installs = families('install');
const cleans = families('clean');
const dryRuns = families('publish-dry');
const publishId = id => id.replace('publish-dry', 'publish');

// The words each route puts before Cargo's own arguments.
const name = '[A-Za-z0-9][A-Za-z0-9._-]*';
const routes = ['', 'local-'].flatMap(local => [
  [local, []], [`${local}toolchain-`, [regex(`\\+${name}`)]], [`${local}rustup-run-`, ['run', regex(name), 'cargo']]]);
const unlisted = routes.map(([route]) => `${route}cargo-unlisted`);
const helpTopics = routes.map(([route]) => `${route}cargo-help-topic`);

const globals = {flags: ['-v', '--verbose', '-q', '--quiet', '--locked', '--offline', '--frozen'], values: ['--color', '--manifest-path']};
const toolInstalls = ['install', 'binstall', 'install-update'];
// The fallback checks paths, so Shield ranks it level with an options grammar,
// where Ask wins, and above a plain prefix, which it would override.
const options = (prefix, {flags = [], values = [], ...rest}) =>
  ({kind: 'options', prefix, flags, values, operands: true, unknown_options: 'skip', ...rest});
const words = (...prefix) => options(prefix, {});
const uses = (prefix, names, kind) => options(prefix, {[kind]: names, require_any: names});
const install = {setting: 'tool_installs', reason: 'Install Cargo tools for this user account.'};
const publish = {setting: 'package_publishing', reason: 'Publish the crate to a registry.'};
const gitSource = {reason: 'Use a crate from a Git repository instead of the registry.'};
const otherRegistry = {reason: 'Use a registry other than crates.io.'};
const release = {reason: 'Publish crates, and tag and push the repository.'};
// Path options of Cargo and its common plugins, checked with either spelling.
const inputs = ['--manifest-path', '--target', '--lockfile-path', '--config-file', '--binaries-metadata', '--cargo-metadata', '--workspace-root', '--path'];
const outputs = ['--target-dir', '--artifact-dir', '--out-dir', '--output-path', '--output-dir', '--archive-file', '--extract-to', '--root'];
// Shield refuses an undeclared option that a declared one starts with, so
// `--config` is declared beside `--config-file`; another rule reviews it.
const pathOptions = {values: ['--config', ...inputs, ...outputs],
  options: Object.fromEntries([...inputs.map(option => [option, readable]), ...outputs.map(option => [option, writable])])};
// Subcommands whose path options are those. In other ones, aliases and plugins,
// any attached value can be a path. Arguments of `run` and `test` can too, but
// they belong to the project's own program.
const checked = ['add', 'audit', 'b', 'bench', 'build', 'c', 'check', 'clean', 'clippy', 'd', 'deny', 'doc', 'fetch', 'fix', 'fmt',
  'generate-lockfile', 'help', 'info', 'init', 'insta', 'install', 'llvm-cov', 'locate-project', 'metadata', 'new', 'nextest', 'package',
  'pkgid', 'publish', 'r', 'read-manifest', 'remove', 'rm', 'run', 'search', 't', 'test', 'tree', 'update', 'vendor'];
// Their arguments belong to the project's own program, so only options are checked.
const programs = {one_of: ['run', 'r', 'test', 't', 'bench']};
/** Allow a subcommand in an approved folder, with its paths checked. */
function fallback(conditions, before, subcommand, operands = {}) {
  const {requirements} = wordCheck({prefix: before, ...pathOptions});
  const {operands: _, ...checks} = requirements.argument_paths;
  return {decision: 'allow', reason: 'Run Cargo, its plugins and project aliases. Rules for known risks ask first.',
    conditions: {...structuredClone(conditions), arguments: routed(before, words(subcommand))},
    requirements: {cwd: {within: {root: 'write'}}, argument_paths: {...checks, ...operands}},
    on_unmet: {decision: 'ask', message: 'Run Cargo in an approved folder, on files inside the approved folders and away from protected settings.'}};
}
// [name, arguments after the route, detail]
const reviews = [
  ['install-form', words({one_of: toolInstalls}), install],
  ['publish-form', options(['publish'], {flags: ['--dry-run'], forbid: ['--dry-run']}), publish],
  ['git-source', uses([{one_of: ['add', 'install', 'binstall']}], ['--git'], 'values'), gitSource],
  ['registry-change', words({one_of: ['yank', 'owner']}), {reason: 'Change a published crate or its owners.'}],
  ['account-change', words({one_of: ['login', 'logout', 'config', 'credential']}), {reason: 'Change or show registry credentials and settings.'}],
  ['other-registry-read', options([{one_of: ['info', 'search']}], {values: [{name: '--registry', match: {not: regex('crates-io')}}], require_any: ['--registry']}), otherRegistry],
  ['registry-first', contains([regex('(?s).*')], [regex('--registry(?:=.*)?')]), otherRegistry],
  ['uninstall', words('uninstall'), {reason: 'Remove installed Cargo tools from this user account.'}],
  ['nextest-self', words('nextest', 'self'), {reason: 'Replace the Nextest program.'}],
  ['nextest-self-after-option', words('nextest', regex('-.*'), 'self'), {reason: 'Replace the Nextest program.'}],
  ['nextest-runner', uses(['nextest'], ['--debugger', '--tracer', '--user-config-file', '--tool-config-file'], 'values'),
    {reason: 'Run tests through another program, or with settings that can name one.'}],
  ['watch-command', contains([...option('-s', '--shell'), '--'], ['watch']), {reason: 'Run any command each time a file changes.'}],
  ['release', uses([{one_of: ['release', 'smart-release']}], ['-x', '--execute'], 'flags'), release],
  ['workspace-publish', words({one_of: ['workspaces', 'ws']}, 'publish'), release],
  ...[0, 1, 2].map(count => [`outside-value${count ? `-after-${count}` : ''}`,
    contains([outsideValue], [...Array(count).fill(regex('-.*')), {not: regex(`[-+].*|${checked.join('|')}`)}]),
    {reason: 'Review an option value outside the project. Use a project-relative path.'}]),
];
// Cargo's global options can come before the subcommand. A grammar declares
// them only without a route, so a routed command that starts with an option,
// which no other rule names, is searched for the same words.
const routedReviews = [
  ['install-after-option', contains(toolInstalls, [regex('-.*')]), install],
  ['publish-after-option', contains(['publish'], [regex('-.*')]), publish],
  ['git-source-after-option', contains(option('--git'), [regex('-.*')]), gitSource],
  ['account-after-option', contains(['yank', 'owner', 'login', 'logout', 'config', 'credential', 'uninstall'], [regex('-.*')]),
    {reason: 'Change registry credentials, a published crate or installed Cargo tools.'}],
];
const reviewsOf = before => before.length ? [...reviews, ...routedReviews] : reviews;
const routed = (before, args) =>
  ({...args, prefix: [...before, ...args.prefix], ...(before.length || args.kind === 'risk_tokens' ? {} : {leading: globals})});
const reviewIds = ([route, before]) => reviewsOf(before).map(([id]) => `${route}cargo-${id}`);
const addedTo = route => [`${route[0]}cargo-program`, ...reviewIds(route)];
const reviewRules = rules => routes.flatMap(([route, before]) => {
  const {executable} = findEntry(rules, `${route}cargo-unlisted`).conditions;
  return reviewsOf(before).map(([id, args, detail]) => rule(`${route}cargo-${id}`, executable, structuredClone(routed(before, args)), detail));
});

export const changedRules = [...installs, ...cleans, ...unlisted, ...helpTopics];
export const changedGates = [];
export const addedRules = [...installs.map(id => `${id}-allowed`), ...dryRuns.map(publishId),
  ...routes.map(([route]) => `${route}cargo-program`), ...routes.flatMap(reviewIds)];
export const addedGates = [];
export const addedCapabilities = ['unknown-options-v1'];

const withoutDryRun = ({require_all: required, ...grammar}) => {
  const rest = required.filter(name => name !== '--dry-run');
  return {...grammar, ...(rest.length ? {require_all: rest} : {})};
};

export async function buildPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  Object.assign(pack.settings, settings);
  pack.capabilities.push(...addedCapabilities);
  const {rules} = pack;
  const added = [];
  for (const id of installs) added.push({...structuredClone(findEntry(rules, id)), id: `${id}-allowed`,
    when: allows('tool_installs'), decision: 'allow', reason: 'Install Cargo tools for this user account.'});
  for (const id of dryRuns) {
    const rule = structuredClone(findEntry(rules, id));
    rule.conditions.arguments = withoutDryRun(rule.conditions.arguments);
    rule.requirements.argument_paths.grammar = withoutDryRun(rule.requirements.argument_paths.grammar);
    added.push({...rule, id: publishId(id), when: allows('package_publishing'), decision: 'allow',
      reason: 'Publish the crate to the default registry.',
      on_unmet: {decision: 'ask', message: 'Publish a crate inside the approved folders.'}});
  }
  for (const id of cleans) Object.assign(findEntry(rules, id),
    {decision: 'allow', reason: 'Delete build output in the project\'s target directory.'});
  reviewWhen(rules, 'tool_installs', installs);
  for (const [route, before] of routes) {
    const all = findEntry(rules, `${route}cargo-unlisted`);
    const {conditions} = all;
    Object.assign(all, fallback(conditions, before, {not: programs}, {operands: writable}));
    added.push({id: `${route}cargo-program`, ...fallback(conditions, before, programs)});
  }
  for (const id of helpTopics) Object.assign(findEntry(rules, id), {decision: 'allow', reason: 'Show help for a Cargo command.'});
  rules.push(...added, ...reviewRules(rules));
  return pack;
}

/** The command index with the new rules beside the ones they came from. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) {
    const own = new Set(command.rule_ids);
    command.rule_ids.push(...installs.filter(id => own.has(id)).map(id => `${id}-allowed`),
      ...dryRuns.filter(id => own.has(id)).map(publishId),
      ...routes.filter(([route]) => own.has(`${route}cargo-unlisted`)).flatMap(addedTo));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);
export {nowAllowed};

export const guide = () => `# Rust permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Two settings decide whether common Cargo actions ask. Each is \`allow\` by
default; choose \`ask\` to review every request, as 0.2.15 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| \`tool_installs\` | \`cargo install\` from the default registry or a project folder | \`--git\`, \`--index\`, \`--registry\`, \`--config\`, and \`cargo uninstall\` |
| \`package_publishing\` | \`cargo publish\` | \`--registry\`, \`--index\`, \`--token\`, a crate outside the approved folders, \`cargo yank\` |

They also cover \`cargo +TOOLCHAIN\` and \`rustup run TOOLCHAIN cargo\`, and have
the same names in the Go, Node and Python packs. Installing a crate runs its
build script. A published version can be yanked but not replaced.

\`cargo clean\` no longer asks, since its target folder must already be inside
the approved write folders. Outside them it is refused, as before.

## Allowed by default

Project aliases, Cargo plugins and options this pack does not name run without
asking. 0.2.15 asked for all of them:

\`\`\`sh
cargo xtask check-notices
cargo machete
cargo build --timings
\`\`\`

They run project code, as \`cargo run\` and \`cargo test\` do. These still ask:

- a working folder, file or path option outside the approved folders, or a
  protected file such as \`.env\`. Arguments of the program that \`cargo run\`
  or \`cargo test\` starts are not checked;
- \`cargo yank\`, \`owner\`, \`login\`, \`logout\`, \`config\` and \`uninstall\`;
- \`--git\` with \`add\` or \`install\`, and other registries;
- \`--config\` and \`-Z\`;
- \`cargo nextest self\`, \`--debugger\`, \`--tracer\`, \`--user-config-file\` and
  \`--tool-config-file\`;
- \`cargo watch -s\` or \`--\`, which run any command;
- \`cargo release --execute\` and \`cargo workspaces publish\`, which publish
  crates, tag and push.

Everything else carries forward from [0.2.15](../0.2.15/README.md).

Regenerate with \`npm run build:pack -- rust\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
