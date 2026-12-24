// Bun 0.3.0: allow project work by default, ask for named risks, and let
// settings decide about packages.
//
// 0.2.0 asked for everything but help and version output, `bun test` and
// `bun install` included. Shield treats Bun as an interpreter when it runs from
// a shell, so the everyday subcommands, common script names and existing script
// files need `trust_execution`; the other Allows cover direct requests.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, executableOf, option, outsideValue, readable, regex, rule, starts, wordCheck, writable}
  from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {otherPackage, ownPackTools, remotePattern, shells} from '../shared/package-runners.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('bun', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('bun', version);
export const settings = pickSettings('package_additions', 'tool_installs', 'package_execution', 'package_publishing');
export const addedCapabilities = ['argument-paths-v1', 'argument-path-file-kind-v1', 'argument-path-indices-v1', 'trust-execution-v1', 'access-paths-v1', 'regex-v1', 'requirements-v1'];
export const changedRules = [];
export const changedGates = [];
export const addedGates = [];
export const removedRules = ['effect-switches', 'package-and-project-changes', 'pm-changes', 'bun-review', 'bunx-review'];
export const packFields = {code_variables: [
  {name: 'BUN_OPTIONS', reason: 'Adds options to every Bun command, including ones that load other code.'},
]};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const subcommands = ['test', 'run', 'build', 'install', 'i', 'ci', 'add', 'a', 'remove', 'rm', 'update', 'outdated', 'audit', 'info', 'why', 'dedupe', 'prune',
  'link', 'unlink', 'patch', 'init', 'create', 'c', 'publish', 'pm', 'x'];
// `bun NAME` runs a package script. Other names work as `bun run NAME`.
const scripts = ['dev', 'start', 'serve', 'preview', 'watch', 'lint', 'format', 'fmt', 'typecheck', 'type-check', 'tsc', 'check', 'validate', 'verify', 'clean', 'generate',
  'codegen', 'compile', 'bundle', 'e2e', 'coverage', 'docs', 'storybook'];
const modes = ['--watch', '--hot', '--bun', '--smol', '--silent'];

function newRules() {
  const bun = executableOf(old.rules, 'bun-review');
  const bunx = executableOf(old.rules, 'bunx-review');
  const any = regex('(?s).*');
  const flag = regex('(?s)-.*');
  const outputs = Object.fromEntries(['--outdir', '--outfile', '--cache-dir'].map(name => [name, writable]));
  const paths = wordCheck({values: Object.keys(outputs), options: outputs, words: readable});
  const remote = regex(`(?s)${remotePattern}`);
  const code = regex('(?s)(?:-[ep].*|--(?:eval|print)(?:=.*)?|-)');
  const tool = regex(`(?s)${ownPackTools}`);
  const add = {one_of: ['add', 'a', 'install', 'i', 'update']};
  // Global options can come before the subcommand.
  const leads = [['', []], ['-after-flag', [flag]]];
  const each = (id, executable, words, form, detail) => leads.map(([suffix, lead]) => rule(`${id}${suffix}`, executable, form([...lead, ...words]), detail));
  const from = words => starts(...words);
  const scan = anyOf => words => contains(anyOf, words);
  const without = flags => prefix => ({kind: 'options', prefix, flags, values: [], operands: true, unknown_options: 'skip', forbid: flags});
  const inProject = {within: {root: 'write'}};
  const projectReason = 'Run Bun in the project. Rules for known risks ask first.';
  const trusted = (id, prefix) => {
    const entry = rule(id, bun, {kind: 'sequence', prefix, rest: {kind: 'each', min: 0, max: 256, match: any}}, {decision: 'allow', trust_execution: true, reason: projectReason, ...paths});
    entry.conditions.cwd = inProject;
    return entry;
  };
  const script = {kind: 'options', prefix: [], flags: [], values: [], parse: 'stop_at_operand', operands: {match: any, min: 1, max: 256}};
  const file = rule('bun-script', bun, script, {decision: 'allow', trust_execution: true, reason: 'Run an existing script in an approved write folder, including its imports and child processes.'});
  Object.assign(file.conditions, {cwd: inProject, argument_paths: {grammar: script, operand_indices: [0], operands: {kind: 'file', path: inProject}}});
  const runs = [['bunx', bunx, []], ['bun-x', bun, ['x']]];
  return [
    rule('bun-default', bun, starts(otherPackage), {decision: 'allow', reason: projectReason, ...paths}),
    rule('bun-default-after-flag', bun, starts(flag, otherPackage), {decision: 'allow', reason: projectReason, ...paths}),
    trusted('bun-subcommand', [{one_of: [...subcommands, ...scripts]}]),
    trusted('bun-mode', [{one_of: modes}, {one_of: [...subcommands, ...scripts]}]),
    file,
    rule('bunx-default', bunx, starts(otherPackage), {decision: 'allow', reason: 'Run a package, downloading it if needed.', ...paths}),
    rule('bunx-default-after-flag', bunx, starts(flag, otherPackage), {decision: 'allow', reason: 'Run a package, downloading it if needed.', ...paths}),
    rule('bunx-default-after-package', bunx, starts({one_of: ['-p', '--package']}, any, otherPackage),
      {decision: 'allow', reason: 'Run a package, downloading it if needed.', ...paths}),
    ...[['bun', bun], ['bunx', bunx]].flatMap(([name, executable]) => [
      rule(`${name}-outside-value`, executable, contains([outsideValue]), {reason: 'Review an option value outside the project. Use a project-relative path.'}),
      rule(`${name}-registry`, executable, contains(option('--registry', '--cafile', '--ca')), {reason: 'Use another package registry or certificate.'}),
    ]),
    rule('bun-network-debugger', bun, contains([regex(String.raw`--inspect(?:-brk|-wait)?=(?:0\.0\.0\.0|\[?::\]?).*`)]), {reason: 'Open a debugger to the network.'}),

    ...each('bun-add', bun, [{one_of: ['add', 'a', 'update']}], without(['-g', '--global']), {setting: 'package_additions', reason: 'Add or update dependencies.'}),
    ...each('bun-install-package', bun, [{one_of: ['install', 'i']}], scan([regex('(?s)[^-].*')]), {setting: 'package_additions', reason: 'Add dependencies.'}),
    ...each('bun-global', bun, [add], scan(['-g', '--global']), {setting: 'tool_installs', reason: 'Install command-line tools for this user account.'}),
    ...each('bun-create', bun, [{one_of: ['create', 'c']}], from, {setting: 'package_execution', reason: 'Download and run a template.'}),
    ...each('bun-publish', bun, ['publish'], without(['--dry-run']), {setting: 'package_publishing', reason: 'Publish the package to the registry.'}),
    ...runs.flatMap(([name, executable, words]) => [
      rule(`${name}-execution`, executable, contains([regex('(?s)[^-].*')], words), {setting: 'package_execution', reason: 'Run a package, downloading it if needed.'}),
      rule(`${name}-shell`, executable, contains(shells, words), {reason: 'Run a shell or download through Bun.'}),
      ...[['', []], ['-after-flag', [flag]], ['-after-package', [{one_of: ['-p', '--package']}, any]]].map(([suffix, lead]) =>
        rule(`${name}-remote${suffix}`, executable, starts(...words, ...lead, remote), {reason: 'Run a package from outside the registry.'})),
    ]),

    ...each('bun-add-remote', bun, [add], scan([remote, regex(String.raw`[A-Za-z0-9_][\w.-]*/[\w.-]+(?:#.*)?`)]), {reason: 'Install a package from outside the registry.'}),
    ...each('bun-publish-code', bun, ['publish'], scan(option('--otp')), {reason: 'Pass a one-time code on the command line.'}),
    // Code from the command line, before the script name. Later words are the
    // script's own options.
    ...[[], [flag], ['run'], ['run', flag]].map((lead, index) => rule(`bun-code-${index}`, bun, starts(...lead, code), {reason: 'Run code that Shield cannot check.'})),
    ...['pm', 'list'].map(word => rule(`bun-${word}-code`, bun, contains([code], [word]), {reason: 'Run code that Shield cannot check.'})),
    ...[[], [flag], ['run'], ['run', flag]].map((lead, index) => rule(`bun-remote-script-${index}`, bun, starts(...lead, remote), {reason: 'Run a remote script.'})),
    ...each('bun-shell', bun, [{one_of: ['repl', 'exec']}], from, {reason: 'Run code or shell commands that Shield cannot check.'}),
    ...each('bun-upgrade', bun, ['upgrade'], from, {reason: 'Replace the Bun program.'}),
    ...each('bun-trust', bun, ['pm', 'trust'], from, {reason: 'Let dependencies run their install scripts.'}),
    // A tool's own pack decides first, because this is a fallback.
    // Without it, Baseline would allow bunx as a program it does not know.
    ...[[], [flag], [{one_of: ['-p', '--package']}, any]].map((lead, index) => rule(`bunx-own-pack-${index}`, bunx, starts(...lead, tool),
      {fallback: true, reason: 'Run a tool that changes databases or deployments.'})),
    ...[[], [flag], ['run'], ['run', flag], ['x'], ['x', flag]].map((lead, index) => rule(`bun-own-pack-${index}`, bun, starts(...lead, tool),
      {fallback: true, reason: 'Run a tool that changes databases or deployments.'})),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  Object.assign(pack, structuredClone(packFields));
  pack.settings = structuredClone(settings);
  pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', 'code-variables-v1', ...addedCapabilities])];
  pack.rules = [...pack.rules.filter(({id}) => !removedRules.includes(id)), ...structuredClone(built)];
  return pack;
}

/** The command index with the new rules in place of the removed ones. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) {
    command.rule_ids = command.rule_ids.filter(id => !removedRules.includes(id));
    command.rule_ids.push(...built.filter(({conditions}) => conditions.executable.one_of.includes(command.name)).map(({id}) => id));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export const nowAllowed = askedExcept(await caseDocuments(previous), stillAsk);
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Bun permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

\`bun\` and \`bunx\` run without asking, unless a rule below asks. 0.2.0 asked for
everything but help and version output:

\`\`\`sh
bun test
bun run lint
bun scripts/build.ts
bun install --frozen-lockfile
bun build ./src/index.ts --outdir ./dist
\`\`\`

These run project code: scripts, tests, macros and plugins. From a shell, a
script file must exist in an approved write folder. \`bun NAME\` covers common
script names such as \`dev\` and \`lint\`; use \`bun run NAME\` for others.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`package_additions\` | \`bun add\`, \`bun install PACKAGE\`, \`bun update\` |
| \`tool_installs\` | \`bun add -g\` and other global installs |
| \`package_execution\` | \`bunx\`, \`bun x\`, \`bun create\` |
| \`package_publishing\` | \`bun publish\`, except with \`--dry-run\` |

The Go, Node, PHP, Python and Rust packs use the same names. With \`ask\`,
\`package_additions\` also reviews \`bun install -g\`.

## Asks with any setting

- inline code (\`-e\`, \`-p\`), standard input, \`bun repl\` and \`bun exec\`;
- packages and scripts from a URL or Git, another \`--registry\`, and shells or
  \`curl\` through \`bunx\`;
- \`bun pm trust\`, \`bun upgrade\`, and a one-time code on the command line;
- a file outside the approved folders, or a protected one such as \`.env\`;
- a debugger open to the network, and an inline \`BUN_OPTIONS\` assignment;
- Prisma, Wrangler, the AWS CDK and Supabase, unless their own pack decides.

Regenerate with \`npm run build:pack -- bun\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/bun/bun-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
