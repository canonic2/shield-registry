// Android 0.3.0: allow emulators, SDK tooling and more of the device shell by
// default, and let settings decide about physical devices and SDK packages.
//
// ADB keeps its review: its shell runs code on a device, so new forms are
// named here. The other tools allow by default and ask for named risks.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {findEntry, retainedCases} from '../shared/action-settings.mjs';
import {askedExcept, contains, outsideValue, readable, regex, rule, starts, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {deviceSettings} from '../shared/device-settings.mjs';
import {pickSettings} from '../shared/package-settings.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {actionSettingCases, stillAsk} from './action-setting-cases.mjs';

export const previous = packDirectory('android', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('android', version);
export const settings = {device_changes: deviceSettings.device_changes, ...pickSettings('tool_installs')};
export const addedCapabilities = ['fallback-rules-v1', 'negated-selectors-v1', 'requirements-v1', 'unknown-options-v1'];
export const changedGates = [];
export const addedGates = [];
export const removedRules = [];
export const packFields = {};

const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
const allowed = {emulator: writable, sdkmanager: readable, avdmanager: writable, bundletool: writable, zipalign: writable};
export const changedRules = Object.keys(allowed).map(name => `${name}-operation`);
const executable = name => findEntry(old.rules, `${name}-operation`).conditions.executable;

// Without the Windows script launchers, which read their arguments again.
const adbProgram = findEntry(old.rules, 'adb-devices').conditions.executable;

const plain = '[A-Za-z0-9_@%+=:,./*-]+';
const serial = regex('[A-Za-z0-9._:-]+');
// Device selectors, as the existing ADB rules write them.
const selectors = [[], [{one_of: ['-s', '-t']}, serial], [{one_of: ['-d', '-e']}]];
// The ones that can name a physical device.
const physical = [[], ['-d'], [{one_of: ['-s', '-t']}, {not: regex('emulator-[0-9]+')}]];
const deviceShell = {one_of: ['shell', 'exec-out']};
// Programs that read, or drive the app under test.
const readers = ['cat', 'date', 'df', 'du', 'echo', 'find', 'free', 'grep', 'head', 'id', 'md5sum', 'sha256sum', 'stat', 'tail', 'top', 'uptime', 'wc', 'whoami'];
const shellPrograms = [...readers, 'monkey', 'run-as'];
const riskyWords = ['rm', 'rmdir', 'su', 'sh', 'bash', 'dd', 'reboot', '-delete', '-exec', '-execdir', '-ok', '-okdir', '-fprint', '-fprintf', '-fprint0', '-fls'];

function newRules() {
  const inProject = {within: {root: 'write'}};
  const each = match => ({kind: 'each', min: 0, max: 64, match});
  const sequence = (prefix, rest) => ({kind: 'sequence', prefix, rest});
  const adb = (id, prefix, rest, reason, leads = selectors, options = {decision: 'allow'}) => leads.map((lead, index) =>
    rule(`adb-${id}-${index}`, options.decision ? adbProgram : executable('adb'), sequence([...lead, ...prefix], rest), {...options, reason}));
  const allow = name => {
    const entry = rule(`${name}-default`, executable(name), {kind: 'any'},
      {decision: 'allow', reason: 'Run Android tooling in the project. Rules for known risks ask first.', ...wordCheck({short_clusters: false, words: allowed[name]})});
    entry.conditions.cwd = inProject;
    return entry;
  };
  const review = (name, id, args, options) => rule(`${name}-${id}`, executable(name), args, options);
  const devices = {setting: 'device_changes'};
  const deviceReason = 'Change a physical device or the apps on it. Name an emulator with `-e` or `-s emulator-5554` to skip this review.';
  // One quoted argument: a reading command piped into filters.
  const reading = `(?:(?:getprop|dumpsys|logcat|ls|ps|${readers.filter(name => name !== 'find').join('|')})|pm (?:list|path|dump)|settings (?:get|list))(?: ${plain})*`;
  const pipeline = regex(`${reading}(?: ?\\| ?(?:grep|head|tail|wc|sort|uniq|cut)(?: ${plain})*)*`);
  const driving = 'am|input|monkey';
  return [
    ...adb('more', [{one_of: ['forward', 'reverse', 'emu', 'kill-server', 'reconnect', 'features', 'host-features', 'mdns']}], each(regex(plain)), 'Forward ports, use the emulator console or manage the ADB server.'),
    ...adb('logs', ['logcat'], each(regex(plain)), 'Read device logs.'),
    ...adb('shell-program', [deviceShell, {one_of: shellPrograms}], each({not: regex(`(?s)(?:${riskyWords.join('|')})|.*[^A-Za-z0-9_@%+=:,./*-].*`)}), 'Read from a device or drive the app under test.'),
    ...adb('shell-broadcast', [deviceShell, 'am', 'broadcast'], each(regex(plain)), 'Send a broadcast to an app.'),
    ...adb('shell-pipeline', [deviceShell, pipeline], {kind: 'none'}, 'Filter what a device reports.'),
    ...adb('restart', ['reboot'], {kind: 'none'}, 'Restart a device.'),

    ...adb('device-files', [{one_of: ['install', 'install-multiple', 'push', 'reboot']}], {kind: 'any'}, deviceReason, physical, devices),
    ...adb('device-apps', [deviceShell, {one_of: driving.split('|')}], {kind: 'any'}, deviceReason, physical, devices),
    ...adb('device-apps-quoted', [deviceShell, regex(`(?:${driving}) .*`)], {kind: 'any'}, deviceReason, physical, devices),

    ...Object.keys(allowed).flatMap(name => [allow(name),
      review(name, 'outside-value', contains([outsideValue]), {reason: 'Review a file outside the project. Use a project-relative path.'})]),
    review('emulator', 'data', contains(['-wipe-data']), {reason: 'Erase an emulator\'s data.'}),
    review('emulator', 'internals', contains(['-qemu', '-http-proxy', '-adb-path']), {reason: 'Pass options to QEMU, or change the proxy or ADB program.'}),
    review('sdkmanager', 'packages', starts({not: {one_of: ['--list', '--list_installed', '--version', '--help']}}), {setting: 'tool_installs', reason: 'Install, update or remove Android SDK packages.'}),
    review('sdkmanager', 'license', contains(['--licenses']), {reason: 'Accept Android SDK licenses.'}),
    review('sdkmanager', 'network', contains(['--no_https', regex('--proxy.*')]), {reason: 'Download SDK packages through a proxy or without HTTPS.'}),
    review('avdmanager', 'replace', contains(['delete', 'move', '--force', regex('-f')]), {reason: 'Delete, move or replace a virtual device.'}),
    review('bundletool', 'sign', contains([regex('(?s)--(?:ks|key|stamp)(?:-.*|=.*)?')]), {reason: 'Sign with a stored key.'}),
    review('bundletool', 'device', sequence(['install-apks'], {kind: 'each', min: 0, max: 64, match: {not: regex('--device-id=emulator-[0-9]+')}}), {...devices, reason: deviceReason}),
    rule('apksigner-verify', executable('apksigner'), starts('verify'), {decision: 'allow', reason: 'Check a signature.', ...wordCheck({short_clusters: false})}),
    review('apksigner', 'verify-outside', {kind: 'risk_tokens', prefix: ['verify'], any_of: [outsideValue]}, {reason: 'Review a file outside the project. Use a project-relative path.'}),
  ];
}
const built = newRules();
export const addedRules = built.map(({id}) => id);

export async function buildPack() {
  const pack = structuredClone(old);
  pack.version = version;
  Object.assign(pack.settings, structuredClone(settings));
  pack.capabilities = [...new Set([...pack.capabilities, ...addedCapabilities])];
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
/** A retained command with its program's plain name. */
const written = ({argv, input}) => (argv ?? [input.source ?? input.kind ?? input.tool]).map(word => argv && word.includes(' ') ? `"${word}"` : word).join(' ');
const commandOf = row => written(row).replace(/^\S*[/\\](?=[a-z])/, '').replace(/^(\w+)\.(?:bat|cmd|exe)\b/, '$1');
export const nowAllowed = askedExcept(documents, documents.flatMap(({cases}) => cases)
  .filter(row => row.expected === 'ask' && stillAsk.some(pattern => pattern.test(commandOf(row)) || pattern.test(written(row)))).map(({name}) => name));
export const cases = actionSettingCases;
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = () => `# Android permissions ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

The app test loop, emulators and SDK tooling run without asking:

\`\`\`sh
adb install -r app/build/outputs/apk/debug/app-debug.apk
adb shell 'dumpsys window | grep mCurrentFocus'
emulator -avd Example_API_36 -no-window
bundletool build-apks --bundle=build/app.aab --output=build/app.apks
\`\`\`

The Java pack covers Gradle.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| \`device_changes\` | \`allow\` | Installing with \`adb\` or \`bundletool\`, copying files to a device, starting and driving apps, and restarting it |
| \`tool_installs\` | \`allow\` | Installing, updating and removing SDK packages with \`sdkmanager\` |
| \`app_packages\` | none | The apps agents may uninstall, clear and change permissions for |

With \`device_changes\` set to \`ask\`, commands for a named emulator still run
without asking: use \`adb -e\`, \`adb -s emulator-5554\` or
\`--device-id=emulator-5554\`. Without a selector, Shield cannot tell which
device ADB would use, so it asks. Gradle tasks such as \`installDebug\` are not
covered.

## Asks with any setting

- a file outside the approved folders, or a protected one such as \`.env\`;
- signing keys;
- uninstalling, clearing or changing permissions of an app that
  \`app_packages\` does not list;
- an interactive device shell, \`su\`, \`sh\`, \`rm\`, system settings, and
  redirections or chained commands in the device shell;
- wireless debugging, another ADB server, \`adb root\`, sideloading and bug
  reports;
- erasing an emulator's data, and deleting, moving or replacing a virtual
  device;
- SDK licenses and proxies.

Regenerate with \`npm run build:pack -- android\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/android/android-action-settings.test.mjs\`.
`;

export async function build() {
  await writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});
}

if (isMain(import.meta.url)) await build();
