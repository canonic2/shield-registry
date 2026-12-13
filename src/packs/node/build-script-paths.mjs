// Node 0.6.12 checks the paths a script command names and reviews the folder
// form of everyday commands by name.
//
// - Issue #74: a script passes its arguments on, so `yarn lint --config
//   /tmp/x/lint.config.js` ran code from outside the project under the plain
//   script allowance. Options that name code or configuration now have to
//   resolve inside the project; anything else asks.
// - Issue #83: the 0.6.11 review twins decide `pnpm --dir DIR ...` as written,
//   so it never reached the rules for the plain command. The script, install
//   and listing rules gain a folder form with a checked folder.
// - Issue #76: `yarn install --mode=update-lockfile` and `--mode=skip-build` do
//   less than `yarn install` and share its decision.
// - Issue #73: `yarn workspaces foreach ... run SCRIPT` runs project scripts.
// - Issue #55: `yarn npm info` reads registry metadata, like `npm view`.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {builtins} from './build-everyday.mjs';
import {tools} from './ecosystem-policy.mjs';
import {nodeScriptPathsCases} from './script-paths-cases.mjs';
import {nodeEngineCases} from './engine-cases.mjs';

export const version = '0.6.12';
export const minimumShield = '0.78.0';
export const previous = new URL('../../../packs/canonic/node/0.6.11/', import.meta.url);
export const candidate = new URL(`../../../packs/canonic/node/${version}/`, import.meta.url);

const everyday = {loose: 'allow', recommended: 'allow', strict: 'ask'};
const listing = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const review = {loose: 'ask', recommended: 'ask', strict: 'ask'};
const any = {regex: '(?s).*'};
const named = {regex: '[^-].*'};
const npmVerbs = {one_of: ['run', 'run-script', 'test', 't', 'start', 'stop', 'restart']};

// Not a script: an option, a manager command, or a tool whose own rules check
// its arguments. https://pnpm.io/pnpm-cli lists the pnpm-only commands.
const pnpmBuiltins = ['ci', 'clean', 'clean-install', 'completion', 'completion-server', 'docs', 'get', 'home', 'ic',
  'install-clean', 'install-completion', 'ln', 'pack-app', 'ping', 'pm', 'runtime', 'shim', 'with'];
const reviewed = [...builtins, ...pnpmBuiltins, ...Object.keys(tools), 'playwright', 'playwright-core'];
const script = {not: {regex: `^(?:$|(?s:-.*)|${reviewed.map(name => RegExp.escape(name)).join('|')})$`}};

// Options that make common project tools load a file as code or configuration.
const fileOptions = ['--config', '-c', '--config-path', '--config-file', '--configFile', '--config-dir', '--rcfile',
  '--tsconfig', '--require', '-r', '--import', '--loader', '--experimental-loader', '--preload', '--plugin',
  '--plugin-search-dir', '--resolve-plugins-relative-to', '--rulesdir', '--resolver', '--globalSetup', '--globalTeardown',
  '--setupFiles', '--setupFilesAfterEnv', '--env-file', '--preset'];
// These usually take a built-in name, such as `--format json`, and also load a
// file given by path. A name resolves inside the project like any relative path.
const nameOrFileOptions = ['--project', '--projects', '--env', '--environment', '--testEnvironment', '--testRunner',
  '--runner', '--transform', '--format', '--formatter', '--custom-formatter', '--reporter', '--reporters', '--parser',
  '--plugins'];
export const codeOptions = [...fileOptions, ...nameOrFileOptions];
// Other options whose name begins a checked one. Shield refuses an undeclared
// prefix of a declared option, so `--rule RULE --config FILE` would miss the check.
const prefixOptions = ['--rule', '--run', '--test', '--global', '--report', '--resolve', '--setup'];

const protectedFolders = ['.git', '.shield', '.config/shield', '.codex', '.claude', '.agents', '.aws', '.ssh'];
const folder = {path: {within: {root: 'write'}, exclude: protectedFolders.map(path => ({root: 'write', path}))}};
const folderUnmet = {decision: 'ask', message: 'Use a package folder inside the project or an approved writable folder.'};

// Each route is one spelling of a manager: its executables and the words before
// its own arguments.
function routes(pack) {
  const executable = id => pack.rules.find(rule => rule.id === id).conditions.executable;
  const corepack = executable('corepack-npm-npm-scripts');
  const yarnNames = {one_of: ['yarn', 'yarnpkg']};
  return {
    pnpm: {executable: executable('pnpm-filter-manager-scripts'), prefix: []},
    yarn: {executable: executable('yarn-install'), prefix: []},
    npm: {executable: executable('npm-scripts'), prefix: []},
    'corepack-pnpm': {executable: corepack, prefix: ['pnpm']},
    'corepack-yarn': {executable: corepack, prefix: [yarnNames]},
    'corepack-npm': {executable: corepack, prefix: ['npm']},
  };
}
const folderOptions = {pnpm: ['--dir', '-C'], yarn: ['--cwd'], npm: ['--prefix', '-C']};
const manager = route => route.replace('corepack-', '');

// The folder form of a script, per manager.
const scriptShapes = {
  pnpm: {folder: [{one_of: ['--dir', '-C']}, named, script], 'folder-equals': [{regex: '--dir=.+'}, script]},
  yarn: {folder: ['--cwd', named, script], 'folder-equals': [{regex: '--cwd=.+'}, script]},
  npm: {folder: [{one_of: ['--prefix', '-C']}, named, npmVerbs], 'folder-equals': [{regex: '--prefix=.+'}, npmVerbs]},
};
// A path check can only make a decision stricter, so one precondition covers
// every manager, command and folder form. `npm run lint -- --config FILE` ends
// the manager's options at `--`, so each position of `--` needs its own entry.
const separatorPositions = [0, 1, 2, 3, 4, 5, 6, 7];

function codePathPreconditions(all) {
  const executable = {one_of: [...new Set(Object.values(all).flatMap(route => route.executable.one_of))]};
  return separatorPositions.map(position => {
    const grammar = {kind: 'options', prefix: position ? [...Array(position).fill(any), '--'] : [], flags: [], values: codeOptions,
      optional_values: prefixOptions, operands: true, unknown_options: 'skip', require_any: codeOptions};
    return {id: position ? `code-paths-separator-${position}` : 'code-paths',
      conditions: {domain: 'argv', executable, arguments: grammar},
      requires_any: [{argument_paths: {grammar,
        options: Object.fromEntries(codeOptions.map(name => [name, {path: {within: {root: 'project'}}}]))}}],
      on_unmet: {decision: 'ask',
        message: 'The script would load code or configuration from outside the project. Use a file inside it.'}};
  });
}

// Only the form before the script name sets the folder, so the path grammar
// stops at the first operand.
function folderScriptRules(all) {
  return Object.entries(all).flatMap(([route, {executable, prefix}]) => {
    const options = folderOptions[manager(route)];
    return ['folder', 'folder-equals'].map(shape => ({id: `${route}-${shape}-scripts`,
      conditions: {domain: 'argv', executable,
        arguments: {kind: 'sequence', prefix: [...prefix, ...scriptShapes[manager(route)][shape]], rest: {kind: 'any'}}},
      decision: everyday,
      requirements: {argument_paths: {
        grammar: {kind: 'options', prefix, flags: [], values: options, operands: true, parse: 'stop_at_operand', require_any: options},
        options: Object.fromEntries(options.map(name => [name, folder]))}},
      on_unmet: folderUnmet, reason: 'Run a project script in the named package folder; Strict asks.'}));
  });
}

// The folder form of a rule that already lists its options.
function folderCommandRules(pack, all) {
  return [['pnpm', 'pnpm-install'], ['yarn', 'yarn-install'], ['npm', 'npm-install'],
    ['pnpm', 'manager-inspection'], ['yarn', 'manager-inspection'], ['npm', 'npm-inspect-project']].map(([route, id]) => {
    const rule = structuredClone(pack.rules.find(entry => entry.id === id));
    const options = folderOptions[route];
    const grammar = {...rule.conditions.arguments, require_any: options,
      leading: {flags: [], values: options.map(name => ({name, repeat: 'forbid', match: {regex: '[^-\\r\\n][^\\r\\n]*'}})),
        short_attached: false, short_clusters: false}};
    return {...rule, id: `${route}-folder-${id}`,
      conditions: {...rule.conditions, executable: all[route].executable, arguments: grammar},
      requirements: {argument_paths: {grammar, options: Object.fromEntries(options.map(name => [name, folder]))}},
      on_unmet: folderUnmet};
  });
}

// https://yarnpkg.com/cli/workspaces/foreach and https://yarnpkg.com/cli/npm/info
function yarnRules(all) {
  return ['yarn', 'corepack-yarn'].flatMap(route => {
    const {executable, prefix} = all[route];
    const foreach = [...prefix, 'workspaces', 'foreach'];
    return [
      {id: `${route}-workspaces-foreach-scripts`, conditions: {domain: 'argv', executable, cwd: {within: {root: 'project'}},
        arguments: {kind: 'options', prefix: foreach, parse: 'stop_at_operand', operands: true,
          flags: ['-A', '--all', '-R', '--recursive', '-W', '--worktree', '-p', '--parallel', '-i', '--interlaced',
            '-t', '--topological', '--topological-dev', '-v', '--verbose', '-n', '--dry-run', '--no-private'],
          values: ['-j', '--jobs', '--from', '--include', '--exclude'], optional_values: ['--since']}},
      decision: everyday, reason: 'Run a project script in each selected workspace; Strict asks.'},
      // Every other workspace command, and code from a path this rule cannot
      // place, keeps its review.
      {id: `${route}-workspaces-foreach-review`, conditions: {domain: 'argv', executable,
        arguments: {kind: 'risk_tokens', prefix: foreach, any_of: [...reviewed.filter(name => !Object.hasOwn(tools, name)),
          {regex: `(?s)^(?:${fileOptions.map(name => RegExp.escape(name)).join('|')})(?:=.*)?$`}]}},
      decision: review, reason: 'Review dependency, publication and package commands, and code or configuration files, applied to every workspace.'},
      {id: `${route}-npm-info`, conditions: {domain: 'argv', executable, cwd: {within: {root: 'project'}},
        arguments: {kind: 'options', prefix: [...prefix, 'npm', 'info'], flags: ['--json'], values: ['--fields', '-f'],
          operands: {match: {regex: '[a-zA-Z0-9@][a-zA-Z0-9@/._~^*+<>=|:-]*'}, min: 0, max: 32}}},
      decision: listing, reason: 'Query package metadata from the configured registry; this may access the network and use configured credentials.'},
    ];
  });
}

const installModes = {name: '--mode', match: {one_of: ['update-lockfile', 'skip-build']}};

export async function nodeScriptPathsPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.engines.shield = `>=${minimumShield}, <1.0.0`;
  for (const rule of pack.rules) if (/(?:^|-)yarn-install$/.test(rule.id)) rule.conditions.arguments.values.push(installModes);
  const all = routes(pack);
  pack.preconditions.push(...codePathPreconditions(all));
  pack.rules.push(...folderScriptRules(all), ...folderCommandRules(pack, all), ...yarnRules(all));
  return pack;
}

export async function nodeScriptPathsInventory() {
  const [pack, inventory] = [await nodeScriptPathsPack(), JSON.parse(await readFile(new URL('commands.json', previous)))];
  const old = new Set(JSON.parse(await readFile(new URL('pack.yml', previous))).rules.map(rule => rule.id));
  for (const command of inventory.commands) for (const rule of pack.rules)
    if (!old.has(rule.id) && rule.conditions.executable.one_of.includes(command.name)) command.rule_ids.push(rule.id);
  return inventory;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Node permissions ${version}

Safety change: a project script that loads code or configuration from outside the
project asks in every profile. A script passes its arguments to its tool, and
many tools run their configuration as code, so this form ran unreviewed under
Loose and Recommended:

\`\`\`sh
yarn lint --config /tmp/elsewhere/lint.config.js
\`\`\`

The check covers ${codeOptions.map(name => `\`${name}\``).join(', ')},
written after the script name or after \`--\`, for npm, pnpm, Yarn and their
Corepack, workspace, filter and folder forms. Files inside the project keep the
script's decision, and other options are not restricted.

Commands that gain a decision of their own:

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| Scripts in a package folder: \`pnpm --dir DIR run lint\`, \`pnpm -C DIR test\`, \`yarn --cwd DIR lint\`, \`npm --prefix DIR run lint --fix\` | Allow | Allow | Ask |
| Plain installs in a package folder, such as \`pnpm --dir DIR install\` | Allow | Allow | Ask |
| Listings in a package folder, such as \`pnpm --dir DIR list\` | Allow | Allow | Allow |
| \`yarn install --mode=update-lockfile\` and \`--mode=skip-build\` | Allow | Allow | Ask |
| \`yarn workspaces foreach -A run SCRIPT\` | Allow | Allow | Ask |
| \`yarn npm info PACKAGE\` | Allow | Allow | Allow |

The package folder can be relative or absolute and has to resolve inside an
approved writable folder, outside agent settings; another folder asks. Package
execution asks with or without a folder, as \`pnpm exec jest\` does. Tools with
their own argument checks, such as \`eslint\` and \`vitest\`, ask when run through a
folder option; run them from the folder.

\`yarn workspaces foreach\` asks for \`exec\`, \`add\`, \`npm publish\` and other
manager commands, for options this pack doesn't list, and for any option that
names a configuration or code file.

Other decisions follow [0.6.11](../0.6.11/README.md).

Requires Shield 0.78.0 or later. A trusted project Node test command can appear
in a literal \`&&\` chain when every command passes its own checks. The retained
shell-chain fixture uses that reviewed current-engine expectation; published
fixtures in previous versions remain unchanged.

Generate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-script-paths.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const name of await caseFileNames(previous)) {
    const document = JSON.parse(await readFile(new URL(name, previous)));
    const cases = nodeEngineCases(document.cases, minimumShield);
    if (cases.every((fixture, index) => fixture === document.cases[index]))
      await copyFile(new URL(name, previous), new URL(name, candidate));
    else await writeFile(new URL(name, candidate), JSON.stringify({...document, cases}, null, 2) + '\n');
  }
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await nodeScriptPathsPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await nodeScriptPathsInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(nodeScriptPathsCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
