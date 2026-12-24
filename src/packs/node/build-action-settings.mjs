// Node 0.8.0: let settings decide about packages and browser runs.
//
// The unlisted-command reviews still cover each package manager, so every
// setting needs an Allow for its default as well as the review for `ask`. Tools
// with their own Canonic pack are left out of the `npx` Allow: some of those
// packs review them only as a fallback, which this Allow would override.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {actionSetting, allows, asks, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {contains, option, outsideValue, regex, rule, starts, wordCheck} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, nowAllowed} from './action-setting-cases.mjs';

export const previous = packDirectory('node', '0.7.1');
export const version = '0.8.0';
export const directory = packDirectory('node', version);
export const settings = {
  ...pickSettings('package_additions', 'tool_installs', 'package_execution', 'package_publishing'),
  browser_runs: actionSetting('Let the agent run Playwright tests and open its browsers and reports without asking?',
    'Whether Playwright tests, browser windows, recordings, traces and reports ask first. Files outside the approved folders ask with either value.'),
};
export const addedCapabilities = [];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const matching = pattern => old.rules.filter(({id, decision}) => decision === 'ask' && pattern.test(id)).map(({id}) => id);
const additions = matching(/-install-(?:add|update)$/);
const publications = matching(/(?:^|-)(?:npm|manager)-publication$/);
const executions = matching(/(?:^|-)(?:npm-exec|npm-init-package|npx-execution|manager-execution)$/);
const browserRuns = matching(/^playwright-(?:direct|manager)-playwright(?:-core)?-(?:test|open|show-report|show-trace|trace-open)$/);
const browserInstalls = matching(/^playwright-(?:direct|manager)-playwright(?:-core)?-install$/);
// The disclosure rules scan for -g to stop `config get -g` printing a token.
const globals = ['npm-global', 'manager-global', ...['npm', 'manager'].flatMap(name => [2, 3].map(words => `disclosure-${name}-global-${words}`))];
export const changedRules = [...additions, ...publications, ...executions, ...browserRuns, ...browserInstalls, ...globals];

const any = regex('(?s).*');
const shells = ['bash', 'sh', 'zsh', 'fish', 'sudo', 'ssh', 'curl', 'wget'];
// A package from somewhere other than the registry.
const remotePattern = String.raw`(?:(?:[^-].*@)?(?:https?|git|git\+[a-z]+|ssh|file|link|github|gitlab|bitbucket|gist):.*|[^-].*@[\w.-]+/[\w.-]+(?:#.*)?)`;
const remote = regex(`(?s)${remotePattern}`);
const registry = option('--registry', '--userconfig', '--globalconfig');
// More of the flags people add a package with. With `ask`, the review of
// unlisted commands covers them.
const additionFlags = ['--save', '-S', '-P', '--save-prod', '-O', '--save-optional', '--save-peer', '--legacy-peer-deps', '-w', '--workspace-root',
  '--dev', '--exact', '--peer', '--optional'];

const executable = id => findEntry(old.rules, id).conditions.executable;
const corepack = id => findEntry(old.rules, id).conditions.arguments;
// Each package manager directly and through Corepack.
const npm = [['npm', executable('npm-exec'), []], ['corepack-npm', executable('corepack-npm-npm-exec'), corepack('corepack-npm-npm-exec').prefix]];
const manager = [['manager', executable('manager-execution'), []],
  ['corepack-manager', executable('corepack-pnpm-manager-execution'), corepack('corepack-pnpm-manager-execution').prefix]];
const npx = [['npx', executable('npx-execution'), []],
  ['corepack-npx', executable('corepack-npx-npx-execution'), corepack('corepack-npx-npx-execution').values]];
// A workspace or folder can come before the subcommand.
const leads = [['', []], ['-recursive', [{one_of: ['-r', '--recursive']}]],
  ['-selected', [{one_of: ['--filter', '-F', '-w', '--workspace', '-C', '--dir', '--prefix', '--cwd']}, any]],
  ['-selected-attached', [regex('(?s)--(?:filter|workspace|dir|prefix|cwd)=.*')]]];

const runPackage = 'Run a package, downloading it if needed.';
const runReason = 'Run Playwright and its browsers.';
const installReason = 'Install Playwright browsers for this user account.';
const globalInstall = {kind: 'options', prefix: [{one_of: ['install', 'i', 'add']}], flags: ['-g', '--global', '--ignore-scripts', '--no-audit', '--no-fund'],
  values: [], operands: {match: findEntry(old.rules, 'npm-install-add').conditions.arguments.operands.match, min: 1, max: 32}, require_any: ['-g', '--global']};
// Prisma, Wrangler, AWS CDK and Supabase follow their own packs, or ask.
const ownPack = {not: regex(String.raw`(?s)(?:-.*|(?:prisma7?|@prisma/prisma7|wrangler|cdk|aws-cdk|supabase)(?:@.*)?)`)};
const programs = prefix => [['', [...prefix, ownPack]], ['-after-flag', [...prefix, regex('-.*'), ownPack]],
  ['-after-package', [...prefix, {one_of: ['-p', '--package']}, any, ownPack]]];
const allow = (id, command, args, prefix, setting, reason, extra) => ({
  ...rule(id, command, args, {decision: 'allow', reason, ...wordCheck({prefix}), ...extra}), when: allows(setting)});

function newRules() {
  const rules = [];
  for (const id of additions) {
    const twin = structuredClone(findEntry(old.rules, id));
    delete twin.guidance;
    const {arguments: args} = twin.conditions;
    args.flags = [...new Set([...args.flags, ...additionFlags])];
    rules.push({...twin, id: `${id}-allowed`, when: allows('package_additions'), decision: 'allow', reason: 'Change dependencies using the package registry.'});
  }
  for (const [name, command, before] of [...npm, ...manager]) {
    const isNpm = name.endsWith('npm');
    rules.push(rule(`${name}-other-source`, command, contains(registry, before), {reason: 'Use packages from another source.'}),
      rule(`${name}-remote-package`, command, contains([remote], [...before, {one_of: ['install', 'i', 'add', 'update', 'up', 'upgrade']}]), {reason: 'Install a package from outside the registry.'}));
    // Corepack reviews -g for itself.
    if (!before.length) rules.push({...rule(`${name}-global-install`, command, globalInstall, {decision: 'allow', reason: 'Install command-line tools for this user account.'}),
      when: allows('tool_installs')});
    const runs = {one_of: isNpm ? ['exec', 'x'] : ['exec', 'dlx']};
    for (const [suffix, lead] of before.length ? leads.slice(0, 1) : leads) {
      const at = word => [...before, ...lead, word];
      rules.push(...remotePackage(`${name}-execution${suffix}`, command, at(runs)),
        ...programs(at(runs)).slice(0, isNpm ? 3 : 2).map(([form, words]) => allow(`${name}-execution-allowed${suffix}${form}`, command, starts(...words), before, 'package_execution', runPackage)),
        allow(`${name}-create-allowed${suffix}`, command, starts(...at('create')), before, 'package_execution', runPackage),
        allow(`${name}-publish-allowed${suffix}`, command, starts(...at('publish')), before, 'package_publishing', 'Publish the package to the registry.'),
        rule(`${name}-execution-outside${suffix}`, command, contains([outsideValue], at(runs)), {reason: 'Review an option value outside the project.'}),
        rule(`${name}-execution-shell${suffix}`, command, contains([...shells, '--shell-mode'], at(runs)), {reason: 'Run a shell or download through the package manager.'}),
        rule(`${name}-publish-credentials${suffix}`, command, contains([outsideValue, ...option('--otp')], at('publish')), {reason: 'Pass a one-time code or an outside file.'}));
    }
    if (isNpm) {
      const word = regex('[^-].*');
      rules.push(allow(`${name}-init-package-allowed`, command, starts(...before, 'init', word), [...before, 'init'], 'package_execution', runPackage),
        rule(`${name}-execution-call`, command, call([...before, {one_of: ['exec', 'x']}]), {reason: 'Run a shell command in the environment of a package.'}));
    } else rules.push(allow(`${name}-npm-publish-allowed`, command, starts(...before, 'npm', 'publish'), [...before, 'npm', 'publish'], 'package_publishing', 'Publish the package to the registry.'));
  }
  for (const [name, command, before] of npx) rules.push(
    ...programs(before).map(([form, words]) => allow(`${name}-execution-allowed${form}`, command, starts(...words), before, 'package_execution', runPackage)),
    rule(`${name}-call`, command, call(before), {reason: 'Run a shell command in the environment of a package.'}),
    ...remotePackage(name, command, before),
    rule(`${name}-other-source`, command, contains([...registry, ...shells, outsideValue], before),
      {reason: 'Run a shell, use another registry, or name an outside file.'}));
  for (const [ids, setting, reason] of [[browserRuns, 'browser_runs', runReason], [browserInstalls, 'tool_installs', installReason]])
    for (const id of ids) {
      const {executable: command, arguments: args} = findEntry(old.rules, id).conditions;
      if (args.kind !== 'prefix') throw Error(`${id} is not a prefix rule`);
      rules.push(allow(`${id}-allowed`, command, starts(...args.values), [], setting, reason));
    }
  const limits = (id, command, prefix) => [rule(`${id}-limits`, command, contains([outsideValue, regex('(?s)file:.*'), regex(String.raw`(?:.*=)?(?:0\.0\.0\.0|\[?::\]?)`), '--with-deps'], prefix),
    {reason: 'Use a file outside the project, serve to the network, or install system packages.'}),
    rule(`${id}-skill`, command, {kind: 'options', prefix: [...prefix, 'trace', 'install-skill'], flags: ['--help', '-h'], values: [], operands: true,
      unknown_options: 'skip', forbid: ['--help', '-h']}, {reason: 'Add a skill to the agent setup.'})];
  rules.push(...limits('playwright-direct', executable('playwright-direct-playwright-open'), []),
    ...limits('playwright-core-direct', executable('playwright-direct-playwright-core-open'), []),
    ...limits('playwright-manager', executable('playwright-manager-playwright-test'), [regex('playwright(?:-core)?')]));
  // 0.7.1 reviewed Playwright through npx or exec as any other package.
  for (const [id, command, before] of [
    ['playwright-npx', executable('npx-execution'), []], ['playwright-npx-flag', executable('npx-execution'), [regex('--?(?:y|yes|no|no-install)')]],
    ['playwright-npm-exec', executable('npm-exec'), [{one_of: ['exec', 'x']}]], ['playwright-npm-exec-dashes', executable('npm-exec'), [{one_of: ['exec', 'x']}, '--']],
    ['playwright-manager-exec', executable('manager-execution'), [{one_of: ['exec', 'dlx']}]]]) {
    const prefix = [...before, regex('playwright(?:-core)?(?:@.+)?')];
    const runs = [...prefix, {one_of: ['test', 'open', 'cr', 'ff', 'wk', 'codegen', 'screenshot', 'pdf', 'show-report', 'show-trace', 'trace']}];
    rules.push(rule(`${id}-review`, command, starts(...prefix, {one_of: ['install-deps', 'uninstall', 'clear-cache', 'run-server', 'launch-server', 'run-driver', 'test-server',
      'run-test-mcp-server', 'init-agents', 'init-skills', 'mark-docker-image', 'cli']}), {reason: 'Change the system or agent setup, or start a server.'}),
      rule(`${id}-version`, command, starts(...prefix, {one_of: ['--version', '-V', '--help', '-h']}), {decision: 'allow', reason: 'Show the version or help.'}),
      allow(`${id}-runs-allowed`, command, starts(...runs), [], 'browser_runs', runReason),
      rule(`${id}-runs`, command, starts(...runs), {setting: 'browser_runs', reason: 'Run Playwright and its browsers.'}),
      allow(`${id}-install-allowed`, command, starts(...prefix, 'install'), [], 'tool_installs', installReason),
      rule(`${id}-install`, command, starts(...prefix, 'install'), {setting: 'tool_installs', reason: installReason}),
      ...limits(id, command, prefix));
  }
  return rules;
}
/** A URL, Git or local package to run. Later words are the program's own. */
function remotePackage(name, command, prefix) {
  const reason = 'Run a package from outside the registry.';
  return [['', []], ['-after-flag', [regex('-.*')]], ['-after-package', [{one_of: ['-p', '--package']}, any]]].map(([suffix, lead]) =>
    rule(`${name}-remote-package${suffix}`, command, starts(...prefix, ...lead, remote), {reason}))
    .concat(rule(`${name}-remote-option`, command, contains([regex(`(?s)--package=${remotePattern}`)], prefix), {reason}));
}
/** `-c COMMAND` before the package name. */
function call(prefix) {
  return {kind: 'options', prefix, flags: ['-y', '--yes', '--no', '-q', '--quiet'], values: ['-p', '--package', '-c', '--call', '-w', '--workspace'],
    operands: true, parse: 'stop_at_operand', require_any: ['-c', '--call']};
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  Object.assign(pack.settings, structuredClone(settings));
  reviewWhen(pack.rules, 'package_additions', additions);
  reviewWhen(pack.rules, 'package_execution', executions);
  for (const id of globals) findEntry(pack.rules, id).conditions.arguments.except_options = [structuredClone(globalInstall)];
  reviewWhen(pack.rules, 'browser_runs', browserRuns);
  reviewWhen(pack.rules, 'tool_installs', browserInstalls);
  const reviews = [];
  for (const id of publications) {
    const review = findEntry(pack.rules, id);
    // The other registry changes keep asking.
    const publish = structuredClone(review);
    publish.id = `${id}-publish`;
    publish.when = asks('package_publishing');
    publish.conditions.arguments.any_of = ['publish'];
    reviews.push(publish);
    review.conditions.arguments.any_of = review.conditions.arguments.any_of.filter(word => word !== 'publish');
  }
  pack.rules.push(...structuredClone(built), ...reviews);
  return pack;
}
addedRules.push(...publications.map(id => `${id}-publish`));

/** The command index, listing each new rule beside the rules for its command. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  const {rules} = await buildPack();
  for (const command of index.commands) {
    const own = rules.filter(({id, conditions}) => addedRules.includes(id) && [conditions.executable].flat()
      .some(entry => entry === command.name || entry.one_of?.includes(command.name)));
    command.rule_ids.push(...own.map(({id}) => id).filter(id => !command.rule_ids.includes(id)));
  }
  return `${JSON.stringify(index, null, 2)}\n`;
}

export {nowAllowed};
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Node permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

Adds five settings to [0.7.1](../0.7.1/README.md). Its other rules are unchanged.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`package_additions\` | \`npm install PACKAGE\`, \`pnpm add\`, \`yarn add\`, and updates |
| \`tool_installs\` | \`npm install -g\`, \`pnpm add -g\`, \`playwright install\` |
| \`package_execution\` | \`npx\`, \`npm exec\`, \`pnpm dlx\` and \`exec\`, \`yarn dlx\`, and \`create\` or \`init PACKAGE\` |
| \`package_publishing\` | \`npm publish\`, \`pnpm publish\`, \`yarn publish\` and \`yarn npm publish\` |
| \`browser_runs\` | Playwright tests, browser windows, traces and reports |

They cover the same commands through Corepack. The Go, PHP, Python and Rust
packs use the same names.

\`package_execution\` leaves out Prisma, Wrangler, the AWS CDK and Supabase, which
change databases and deployments. Their own packs decide about them, and
\`npx prisma\` and the like ask when no installed pack does.

## Asks with any setting

- packages from a URL, Git, a local file or another \`--registry\`;
- \`npx -c\`, \`pnpm exec --shell-mode\`, and shells or \`curl\` through a package
  manager;
- \`unpublish\`, \`dist-tag\`, \`deprecate\`, \`owner\` and \`access\`, and a one-time code
  on the command line;
- a file outside the approved folders, or a protected one such as \`.env\`;
- \`playwright install --with-deps\`, which installs system packages.

Regenerate with \`npm run build:pack -- node\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/node/node-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
