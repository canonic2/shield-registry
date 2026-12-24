// Apple 0.3.0: allow builds, tests, simulators and inspection by default, ask
// for named risks, and let settings decide about devices, uploads and packages.
//
// 0.2.0 asked for `xcodebuild build`, `swift test` and `pod install`. Each tool
// also runs as `xcrun TOOL`, so every rule here is written for both forms.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, option, outsideValue, readable, regex, rule, starts, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {deviceSettings} from '../shared/device-settings.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('apple', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('apple', version);
export const settings = {...deviceSettings, ...pickSettings('package_additions', 'tool_installs', 'package_execution', 'package_publishing')};
export const addedCapabilities = ['fallback-rules-v1', 'negated-selectors-v1'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const packFields = {};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const readers = ['xcodebuild', 'swiftlint', 'pod', 'altool', 'stapler', 'pkgutil', 'xccov', 'dwarfdump', 'atos', 'symbols', 'agvtool', 'otool'];
const writers = ['simctl', 'devicectl', 'xctrace', 'swift', 'swiftc', 'codesign', 'notarytool', 'pkgbuild', 'productbuild', 'xcresulttool', 'dsymutil', 'ibtool',
  'actool', 'lipo'];
const allowed = [...readers, ...writers];
export const changedRules = allowed.map(name => `${name}-review`);

// An Allow with a path check beats the pack's refusals, which are plain prefixes.
// So it leaves out every command with one of these words, in any position, and
// the existing refusals, path rules and reviews decide about it. A new review
// would beat those refusals too, so simulators and devices get none that always
// asks: clipboard, keychain, diagnostics and outside paths are left out here.
const outside = String.raw`(?:-[A-Za-z]{1,3}|--?[^=]+=)(?:/|~|\.\.(?:/|$)|\.(?:git|shield|ssh|aws|env|mcp\.json|codex|claude)(?:/|$)).*`;
const leftOut = {
  simctl: ['delete', 'erase', 'uninstall', 'install_app_data', 'remove', 'spawn', 'add', 'diagnose', 'keychain', 'pbpaste', 'pbsync', outside],
  devicectl: ['uninstall', 'manage', 'diagnose', 'sysdiagnose', 'authListing', outside],
  swift: ['format'],
  codesign: ['--entitlements'],
};
const kept = name => ({not: regex(`(?s)(?:${leftOut[name].join('|')})`)});
const any = regex('(?s).*');
const flag = regex('(?s)-.*');
const executable = name => findEntry(old.rules, `${name}-review`).conditions.executable;
// `xcrun TOOL`, `xcrun -r TOOL` and `xcrun --sdk NAME TOOL`.
const leads = [[], [flag], [flag, any], [flag, flag, any]];

function newRules() {
  const defaults = [];
  const reviews = [];
  const inProject = {within: {root: 'write'}};
  const allow = (id, name, args, check) => {
    const entry = rule(id, executable(name), args, {decision: 'allow', reason: 'Build, test and inspect Apple software in the project. Rules for known risks ask first.', ...check});
    entry.conditions.cwd = inProject;
    return entry;
  };
  /** One review of a tool, run directly and through xcrun. */
  const review = (name, id, args, options) => {
    reviews.push(rule(`${name}-${id}`, executable(name), args([]), options));
    leads.forEach((lead, index) => reviews.push(rule(`xcrun-${name}-${id}-${index}`, executable('xcrun'), args([...lead, name]), options)));
  };
  const tokens = list => prefix => contains(list, prefix);
  const words = (...list) => prefix => starts(...prefix, ...list);

  for (const name of allowed) {
    const check = wordCheck({short_clusters: false, words: writers.includes(name) ? writable : readable,
      values: ['pkgbuild', 'productbuild'].includes(name) ? ['--install-location'] : []});
    const rest = leftOut[name] ? {kind: 'each', min: 0, max: 256, match: kept(name)} : {kind: 'any'};
    defaults.push(allow(`${name}-default`, name, leftOut[name] ? {kind: 'sequence', prefix: [], rest} : {kind: 'any'}, check));
    leads.forEach((lead, index) => defaults.push(allow(`xcrun-${name}-default-${index}`, 'xcrun', {kind: 'sequence', prefix: [...lead, name], rest}, check)));
    if (!leftOut[name]?.includes(outside)) review(name, 'outside-value', tokens([outsideValue, regex(String.raw`(?s)(?:[A-Za-z_][\w\[\]=*]*=|@)(?:/|~|\.\./).*`)]), {reason: 'Review a file outside the project. Use a project-relative path.'});
  }
  const lookups = ['--find', '-f', '--show-sdk-path', '--show-sdk-version', '--show-sdk-build-version', '--show-sdk-platform-path', '--show-sdk-platform-version'];
  [[], [flag, any]].forEach((lead, index) => defaults.push(allow(`xcrun-lookup-${index}`, 'xcrun', starts(...lead, {one_of: lookups}), wordCheck({short_clusters: false}))));

  review('xcodebuild', 'account', tokens(['-allowProvisioningUpdates', '-allowProvisioningDeviceRegistration', '-authenticationKeyPath', '-authenticationKeyID', '-authenticationKeyIssuerID']),
    {reason: 'Change certificates, profiles or devices in an Apple developer account.'});
  review('xcodebuild', 'setup', tokens(['-license', '-runFirstLaunch', '-deleteComponent', '-prepareDeviceSupport']), {reason: 'Change this Mac\'s Xcode installation.'});
  review('xcodebuild', 'validation', tokens(['-skipMacroValidation', '-skipPackagePluginValidation']), {reason: 'Run package macros or plugins without Xcode\'s approval check.'});
  review('xcodebuild', 'components', tokens(['-downloadPlatform', '-downloadAllPlatforms', '-downloadComponent', '-importPlatform', '-importComponent']),
    {setting: 'tool_installs', reason: 'Install an Xcode platform or component.'});
  review('xcodebuild', 'export', tokens(['-exportArchive']), {setting: 'app_uploads', reason: 'Export an archive. Its options file can upload the build to App Store Connect.'});

  // These programs inspect a simulator. Others run with access to this Mac.
  for (const name of ['simctl', 'xcrun']) (name === 'simctl' ? [[]] : leads.map(lead => [...lead, 'simctl'])).forEach((lead, index) =>
    defaults.push(allow(`${name}-spawn-inspection-${index}`, name,
      {kind: 'sequence', prefix: [...lead, 'spawn', {not: regex('(?s)-.*')}, {one_of: ['log', 'defaults', 'notifyutil']}], rest: {kind: 'each', min: 0, max: 256, match: kept('simctl')}},
      wordCheck({short_clusters: false, words: writable}))));

  review('devicectl', 'changes', tokens(['install', 'process', 'reboot', 'post', 'set', 'rotate', 'to']), {setting: 'device_changes', reason: 'Change a connected device or the apps on it.'});

  review('swift', 'inline', tokens(['repl', regex('-e'), regex('-')]), {reason: 'Run Swift code Shield cannot read.'});
  reviews.push(rule('swift-bare', executable('swift'), {kind: 'exact', values: []}, {reason: 'Start an interactive Swift session.'}));
  leads.forEach((lead, index) => reviews.push(rule(`xcrun-swift-bare-${index}`, executable('xcrun'),
    {kind: 'sequence', prefix: [...lead, 'swift'], rest: {kind: 'each', min: 0, max: 0, match: any}}, {reason: 'Start an interactive Swift session.'})));
  review('swift', 'sandbox', tokens(['--disable-sandbox', ...option('--allow-network-connections', '--allow-writing-to-directory')]), {reason: 'Give package plugins access outside their sandbox.'});
  review('swift', 'sources', tokens(['config', 'login', 'logout', 'set-mirror', 'unset-mirror']), {reason: 'Change package sources or registry sign-in.'});
  review('swift', 'additions', prefix => contains(['add-dependency', 'update'], [...prefix, 'package']), {setting: 'package_additions', reason: 'Add or update package dependencies.'});
  review('swift', 'installs', prefix => contains(['experimental-install', 'experimental-uninstall'], [...prefix, 'package']), {setting: 'tool_installs', reason: 'Install or remove a command-line tool.'});
  review('swift', 'sdk', words('sdk', {one_of: ['install', 'remove']}), {setting: 'tool_installs', reason: 'Install or remove a Swift SDK.'});
  review('swift', 'publication', prefix => contains(['publish'], [...prefix, 'package-registry']), {setting: 'package_publishing', reason: 'Publish a package.'});

  review('swiftlint', 'remote', tokens([regex('(?s)(?:.*=)?https?://.*')]), {reason: 'Use a lint configuration from the network.'});

  review('pod', 'update', words('update'), {setting: 'package_additions', reason: 'Update dependencies past their locked versions.'});
  review('pod', 'try', words('try'), {setting: 'package_execution', reason: 'Download and open a pod.'});
  review('pod', 'publication', words({one_of: ['trunk', 'repo']}, 'push'), {setting: 'package_publishing', reason: 'Publish a pod.'});
  review('pod', 'ownership', words('trunk', {one_of: ['add-owner', 'remove-owner', 'delete', 'deprecate', 'register']}), {reason: 'Change a published pod, its owners or your CocoaPods account.'});
  review('pod', 'sources', words('repo', {one_of: ['add', 'add-cdn', 'remove']}), {reason: 'Change where pods come from.'});
  review('pod', 'yank', words('spec', 'yank'), {reason: 'Withdraw a published pod.'});
  review('pod', 'inline', words('ipc', 'repl'), {reason: 'Start an interactive session.'});

  review('codesign', 'sign', tokens(['--sign', regex('(?s)--sign=.*'), regex('(?s)-[a-z]*s.*'), '--remove-signature']), {reason: 'Sign with a stored key, or remove a signature.'});
  for (const name of ['pkgbuild', 'productbuild']) review(name, 'sign', tokens(option('--sign')), {reason: 'Sign a package with a stored key.'});
  review('pkgutil', 'forget', tokens(['--forget']), {reason: 'Remove an installed package\'s receipt.'});

  review('notarytool', 'submission', tokens(['submit']), {setting: 'app_uploads', reason: 'Upload a build to Apple for notarization.'});
  review('notarytool', 'credentials', tokens(['store-credentials', regex('(?s)--(?:pass|password)(?:=.*)?')]), {reason: 'Store or pass an account password.'});
  review('altool', 'upload', tokens(['--upload-app', '--upload-package', '--notarize-app']), {setting: 'app_uploads', reason: 'Upload a build to App Store Connect.'});
  review('altool', 'credentials', tokens([regex('-[p]'), regex('(?s)--(?:pass|password)(?:=.*)?'), regex('--(?:generate|store)-.*')]), {reason: 'Create, store or pass account credentials.'});
  return [...defaults, ...reviews];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  pack.settings = structuredClone(settings);
  pack.capabilities = [...new Set([...pack.capabilities, 'settings-v1', ...addedCapabilities])];
  for (const id of changedRules) findEntry(pack.rules, id).fallback = true;
  pack.rules.push(...structuredClone(built));
  return pack;
}

/** The command index, with each new rule beside the review of its tool. */
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of index.commands) command.rule_ids.push(...addedRules.filter(id => id.startsWith(`${command.name}-`)));
  return `${JSON.stringify(index, null, 2)}\n`;
}

const documents = await caseDocuments(previous);
/** A retained command without `xcrun` and its run flag. */
const commandOf = ({argv, input}) => (argv ?? [input.source ?? input.kind ?? input.tool]).join(' ')
  .replace(/^\/(?:usr|opt|Applications)\/\S*\/(?=[\w-]+(?: |$))/, '').replace(/^xcrun (?:(?:-r|--run|-l|--sdk \S+|--toolchain \S+) )*(?=[a-z])/, '');
export const nowAllowed = askedExcept(documents, documents.flatMap(({cases}) => cases)
  .filter(row => row.expected === 'ask' && stillAsk.some(pattern => pattern.test(commandOf(row)) || pattern.test((row.argv ?? []).join(' ')))).map(({name}) => name));
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Apple permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

Builds, tests, simulators and inspection run in the approved write folders
without asking, directly or through \`xcrun\`:

\`\`\`sh
xcodebuild test -scheme Acme -destination 'platform=iOS Simulator,name=iPhone 17'
swift test
pod install
xcrun simctl openurl booted acme://settings
\`\`\`

These run project code: build scripts, tests, macros, manifests and Podfiles.

## Settings

Each is \`allow\` by default; choose \`ask\` to review every request.

| Setting | Covers |
| --- | --- |
| \`device_changes\` | Installing, launching and controlling apps on a physical device, copying files to it, and restarting it with \`devicectl\` |
| \`app_uploads\` | \`altool\` uploads, \`notarytool submit\`, and \`xcodebuild -exportArchive\`, whose options file can upload the build |
| \`package_additions\` | \`pod update\`, \`swift package update\` and \`add-dependency\` |
| \`tool_installs\` | Xcode platforms and components, Swift SDKs, \`swift package experimental-install\` |
| \`package_execution\` | \`pod try\` |
| \`package_publishing\` | \`pod trunk push\`, \`pod repo push\`, \`swift package-registry publish\` |

\`xcodebuild test\` can also run on a physical device, which Shield cannot tell
from the command, so \`device_changes\` does not cover it.

## Asks with any setting

- a file outside the approved folders, or a protected one such as \`.env\`;
- signing, provisioning updates, and most \`security\` commands;
- passwords on the command line, and creating or storing credentials;
- \`xcode-select\` changes, the Xcode license and first launch;
- skipping macro or plugin validation, and plugins outside their sandbox;
- inline Swift, other package sources, and changes to a published pod;
- \`simctl spawn\` for programs other than \`log\`, \`defaults\` and
  \`notifyutil\`, simulator keychains, and reading the clipboard;
- device diagnostics and pairing;
- \`xcrun\` with a tool this pack does not cover.

Deleting or erasing simulators, uninstalling apps, unpairing devices and
deleting keychain items stay refused.

Regenerate with \`npm run build:pack -- apple\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
