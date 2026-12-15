// Android 0.1.2: the ADB and emulator commands an agent's app test loop runs.
//
// 0.1.1 asked for every ADB and emulator invocation except bare ADB help and
// version, so an agent testing an app needed approval for each step. Loose and
// Recommended now allow the bounded forms of that loop on a selected device:
//
// - device discovery, waiting and starting the local server;
// - installing APKs from approved paths, and pushing and pulling files between
//   approved host paths and the device;
// - device-shell commands that launch and stop apps, send input, capture the
//   screen and UI hierarchy, and read logs, packages, settings and properties;
// - forwarding and reversing loopback TCP ports;
// - uninstalling, clearing and changing permissions of the apps the optional
//   `app_packages` setting names;
// - listing AVDs and launching one without changing its files or network.
//
// An optional device selector (`-s`, `-t`, `-d`, `-e`) picks the target. Server
// options (`-H`, `-P`, `-L`, `-a`) and all other forms keep the review. The device
// shell joins the words after `shell` into one command line and parses it, so
// every word must be plain: no spaces, quotes, globs or shell operators.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {deviceQueryCases} from './device-query-cases.mjs';

export const version = '0.1.2';
export const previous = packDirectory('android', '0.1.1');
export const candidate = packDirectory('android', version);
const read = async name => JSON.parse(await readFile(new URL(name, previous)));

const regex = value => ({regex: value});
const packageName = '[A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)*';
// A word the device shell reads literally.
const plain = regex('[A-Za-z0-9_@%+=:,./-]+');
const native = name => regex(`^(?:[^\\r\\n]*[/\\\\])?${name}(?:\\.exe)?$`);
const protectedPaths = ['.git', '.shield', '.ssh', '.aws', '.codex', '.claude', '.env', '.mcp.json'];
const approved = root => ({within: {root}, exclude: protectedPaths.map(path => ({root: 'project', path}))});

// Selectors come first, as prefix words, so commands keep their own -d, -e, -s and -t.
const selectors = [['', []], ['-selected', [{one_of: ['-s', '-t']}, regex('[A-Za-z0-9._:-]+')]], ['-usb-emulator', [{one_of: ['-d', '-e']}]]];
const sequence = (prefix, rest = {kind: 'none'}) => ({kind: 'sequence', prefix, rest});
const each = (match, max = 64) => ({kind: 'each', match, max});
const shells = {one_of: ['shell', 'exec-out']};

// Device-shell commands for driving and inspecting an app. Each word must be plain.
const shellCommands = [
  ['inspect', [{one_of: ['getprop', 'dumpsys', 'logcat', 'screencap', 'screenrecord', 'uiautomator', 'input', 'wm', 'ls', 'ps', 'pidof']}]],
  ['activity', ['am', {one_of: ['start', 'start-activity', 'force-stop', 'kill', 'instrument']}]],
  ['package', ['pm', {one_of: ['list', 'path', 'dump']}]],
  ['settings', ['settings', {one_of: ['get', 'list']}]],
];
// The same commands passed as one quoted word, as in `adb shell "pm list packages"`.
const quoted = regex(`(?:(?:getprop|dumpsys|logcat|screencap|screenrecord|uiautomator|input|wm|ls|ps|pidof)`
  + `|am (?:start|start-activity|force-stop|kill|instrument)|pm (?:list|path|dump)|settings (?:get|list))`
  + `(?: [A-Za-z0-9_@%+=:,./-]+)*`);

const installFlags = ['-r', '-t', '-d', '-g', '-l', '--instant', '--streaming', '--no-streaming', '--incremental', '--no-incremental'];
const apk = {match: regex('(?s)[^-].*\\.apk'), min: 1};
const user = {name: '--user', match: regex('[0-9]+|all|current')};
const transfer = (command, flags, index, root) => selector => {
  const grammar = {kind: 'options', prefix: [...selector, command], flags, values: ['-z'], operands: {match: regex('(?s)[^-].*'), min: 2, max: 2}};
  return {arguments: grammar, argument_paths: {grammar, operand_indices: [index], operands: {path: approved(root)}}};
};
const install = (command, flags, max) => selector => {
  const grammar = {kind: 'options', prefix: [...selector, command], flags, values: [user], operands: {...apk, max}};
  return {arguments: grammar, argument_paths: {grammar, operands: {path: approved('read')}}};
};
const app = {var: 'app_packages'};

const families = [
  ['adb-devices', 'Read the local ADB server’s device list or a device’s state.',
    selector => ({arguments: sequence([...selector, 'devices'], each({exact: '-l'}, 1))})],
  ['adb-device-state', 'Read the local ADB server’s device list or a device’s state.',
    selector => ({arguments: sequence([...selector, regex('get-state|get-serialno|get-devpath'
      + '|wait-for(?:-(?:usb|local|any))?-(?:device|recovery|rescue|sideload|bootloader|disconnect)')])})],
  ['adb-start-server', 'Start the local ADB server on its default loopback port.',
    selector => ({arguments: sequence([...selector, 'start-server'])})],
  ['adb-install', 'Install or update an app on the selected device from an APK in an approved folder.',
    install('install', installFlags, 1)],
  ['adb-install-multiple', 'Install or update an app on the selected device from APKs in an approved folder.',
    install('install-multiple', [...installFlags, '-p'], 64)],
  ['adb-push', 'Copy a file from an approved folder to the selected device.',
    transfer('push', ['--sync', '-Z'], 0, 'read')],
  ['adb-pull', 'Copy a device file into an approved folder.',
    transfer('pull', ['-a', '-Z'], 1, 'write')],
  ['adb-logcat', 'Read or clear the selected device’s logs.',
    selector => ({arguments: sequence([...selector, 'logcat'], each(plain))})],
  ...shellCommands.map(([name, words]) => [`adb-shell-${name}`,
    'Run a device-shell command that launches, stops, drives or inspects apps on the selected device.',
    selector => ({arguments: sequence([...selector, shells, ...words], each(plain))})]),
  ['adb-shell-quoted', 'Run a device-shell command that launches, stops, drives or inspects apps on the selected device.',
    selector => ({arguments: sequence([...selector, shells], {...each(quoted, 1), min: 1})})],
  ['adb-ports', 'Forward or reverse a loopback TCP port between this computer and the selected device.',
    selector => ({arguments: sequence([...selector, {one_of: ['forward', 'reverse']}],
      each(regex('tcp:[0-9]{1,5}|--list|--remove|--remove-all|--no-rebind'), 3))})],
  ['adb-app-uninstall', 'Uninstall an app the app_packages setting names.',
    selector => ({arguments: sequence([...selector, 'uninstall', app])})],
  ['adb-app-uninstall-keep', 'Uninstall an app the app_packages setting names, keeping its data.',
    selector => ({arguments: sequence([...selector, 'uninstall', '-k', app])})],
  ['adb-app-reset', 'Uninstall, clear or reset permissions of an app the app_packages setting names.',
    selector => ({arguments: sequence([...selector, 'shell', 'pm', {one_of: ['clear', 'uninstall', 'reset-permissions']}, app])})],
  ['adb-app-permission', 'Grant or revoke a permission of an app the app_packages setting names.',
    selector => ({arguments: sequence([...selector, 'shell', 'pm', {one_of: ['grant', 'revoke']}, app, regex('[A-Za-z0-9_]+(?:\\.[A-Za-z0-9_]+)+')])})],
];

export async function androidDeviceQueriesPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  const decision = {loose: 'allow', recommended: 'allow', strict: 'deny'};
  const rules = families.flatMap(([id, reason, build]) => selectors.map(([suffix, selector]) => {
    const conditions = build(selector);
    return {id: `${id}${suffix}`, ...(id.startsWith('adb-app-') && {when: [{var: 'app_packages', set: true}]}),
      conditions: {domain: 'argv', executable: native('adb'), ...conditions}, decision, reason};
  }));
  // Emulator options are single-dash words, so each word after the AVD is one of
  // these options or a plain value. Values can't start with `-` or name a path.
  const launchWords = each(regex('-(?:no-window|no-audio|no-boot-anim|no-snapshot|no-snapshot-save|no-snapshot-load'
    + '|read-only|no-metrics|verbose|show-kernel|gpu|memory|cores|port|camera-back|camera-front|netdelay|netspeed|skin)'
    + '|[A-Za-z0-9_.:]+'), 32);
  const avd = regex('[A-Za-z0-9._-]+');
  rules.push(
    {id: 'emulator-list-avds', conditions: {domain: 'argv', executable: native('emulator'),
      arguments: {kind: 'exact', values: ['-list-avds']}}, decision, reason: 'List the AVDs on this computer.'},
    ...[['emulator-launch', ['-avd', avd]], ['emulator-launch-short', [regex('@[A-Za-z0-9._-]+')]]]
      .map(([id, prefix]) => ({id, conditions: {domain: 'argv', executable: native('emulator'), arguments: sequence(prefix, launchWords)},
        decision, reason: 'Launch an existing AVD without changing its disks, data or network settings.'})),
  );
  const ids = new Set(rules.map(rule => rule.id));
  pack.rules = [...pack.rules.filter(rule => rule.id.startsWith('adb-') && rule.id !== 'adb-operation'), ...rules,
    ...pack.rules.filter(rule => !rule.id.startsWith('adb-') || rule.id === 'adb-operation')];
  if (ids.size !== rules.length) throw Error('duplicate Android rule id');
  pack.variables = {app_packages: {type: 'list', items: {type: 'string', match: regex(packageName), max_length: 255}, max_items: 32,
    description: 'Android application IDs agents may uninstall, clear and grant or revoke permissions for on a selected device, such as the builds of the app under test. Other apps keep the review.',
    setup: {question: 'Let agents reset specific Android apps on test devices?', unset: 'Ask for every app',
      value: 'These application IDs', placeholder: 'com.example.app, com.example.app.debug'}}};
  pack.capabilities = [...new Set([...pack.capabilities, 'variables-v1', 'location-v1', 'access-paths-v1', 'argument-paths-v1',
    'argument-path-indices-v1'])].sort();
  return pack;
}

const published = new Set((await read('pack.yml')).rules.map(rule => rule.id));
export const addedRules = (await androidDeviceQueriesPack()).rules.map(rule => rule.id).filter(id => !published.has(id));

export async function androidDeviceQueriesInventory() {
  const inventory = await read('commands.json');
  for (const name of ['adb', 'emulator']) {
    const command = inventory.commands.find(row => row.name === name);
    const fallback = `${name}-operation`;
    command.rule_ids.splice(command.rule_ids.indexOf(fallback), 0, ...addedRules.filter(id => id.startsWith(`${name}-`)));
  }
  return inventory;
}

// Each retained fixture that the test-loop rules now allow.
export const changedExpectations = Object.fromEntries(['adb-devices', 'adb-device-state', 'adb-usb-state',
  'adb-emulator-state', 'adb-shell', 'adb-exec-out', 'adb-start', 'adb-install', 'adb-install-splits', 'adb-push',
  'adb-logcat', 'adb-logcat-file', 'adb-forward', 'adb-reverse', 'emulator-list', 'emulator-launch', 'emulator-short-launch',
  'sdk-emulator'].flatMap(row => ['loose', 'recommended'].map(profile => [`${row}-${profile}`, 'allow'])));

export async function retainedCases(file) {
  const source = await readFile(new URL(file, previous), 'utf8');
  const document = JSON.parse(source);
  const changed = document.cases.filter(row => Object.hasOwn(changedExpectations, row.name));
  for (const row of changed) row.expected = changedExpectations[row.name];
  return changed.length ? JSON.stringify(document, null, 2) + '\n' : source;
}

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

const guide = `# Android development permissions ${version}

Requires Shield \`>=0.85.0, <1.0.0\`.

## App testing with ADB and the emulator

Loose and Recommended allow the commands an agent runs to install, drive and
inspect an app on a test device or emulator. Strict denies them, as it does
every other ADB and emulator operation.

\`\`\`sh
adb devices -l
adb -s emulator-5554 wait-for-device
adb -s emulator-5554 install -r -t app/build/outputs/apk/debug/app-debug.apk
adb shell am start -n com.example.app/.MainActivity
adb shell input tap 540 1200
adb shell input text hello
adb exec-out screencap -p > screenshot.png
adb shell uiautomator dump /sdcard/window.xml
adb pull /sdcard/window.xml build/window.xml
adb logcat -d -v time
adb shell pm list packages com.example
adb shell "dumpsys activity activities"
adb reverse tcp:8081 tcp:8081
adb shell am force-stop com.example.app
emulator -list-avds
emulator -avd Example_API_36 -no-window -no-snapshot -no-audio
\`\`\`

| Operation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`devices\`, \`get-state\`, \`get-serialno\`, \`get-devpath\`, \`wait-for-*\` and \`start-server\` | Allow | Allow | Deny |
| \`install\` and \`install-multiple\` of APKs in approved folders | Allow | Allow | Deny |
| \`push\` from an approved folder and \`pull\` into one | Allow | Allow | Deny |
| \`logcat\` | Allow | Allow | Deny |
| \`shell\` or \`exec-out\` with \`am start\`, \`force-stop\`, \`kill\` or \`instrument\`, \`input\`, \`screencap\`, \`screenrecord\`, \`uiautomator\`, \`dumpsys\`, \`getprop\`, \`logcat\`, \`wm\`, \`ls\`, \`ps\`, \`pidof\`, \`pm list\`, \`pm path\`, \`pm dump\`, \`settings get\` and \`settings list\` | Allow | Allow | Deny |
| \`forward\` and \`reverse\` of \`tcp:PORT\` pairs, and their \`--list\` and \`--remove\` forms | Allow | Allow | Deny |
| \`uninstall\`, and \`shell pm clear\`, \`uninstall\`, \`grant\`, \`revoke\` and \`reset-permissions\`, for apps in \`app_packages\` | Allow | Allow | Deny |
| \`emulator -list-avds\`, and \`emulator -avd NAME\` or \`@NAME\` with display, snapshot, GPU, memory and port options | Allow | Allow | Deny |
| Everything else | Ask | Ask | Deny |

One device selector can come first: \`-s SERIAL\`, \`-t ID\`, \`-d\` or \`-e\`.
\`adb devices\` starts the local ADB server when it isn't running.

### The device shell

The device shell joins the words after \`shell\` into one command line and
parses it again. Each word must be plain: letters, digits and
\`_ @ % + = : , . / -\`. The whole command can also be one quoted word whose
words are plain. Spaces inside a word, quotes, globs such as \`*\`, and shell
operators such as \`;\`, \`&&\`, \`|\`, \`>\` and \`$(...)\` on the device ask, so use
the host shell for pipes and redirection:

\`\`\`sh
adb shell dumpsys window | grep mCurrentFocus
\`\`\`

Input and activity commands act on the selected device as its user would.
Choose a test device or an emulator. Shell commands not listed here, such as
\`rm\`, \`setprop\`, \`settings put\`, \`cmd\`, \`monkey\` and \`run-as\`, ask.

### Apps the agent may reset

Uninstalling an app or clearing its data deletes the data it holds on the
device. Name the apps an agent may reset in the \`app_packages\` setting,
usually the builds of the app under test:

\`\`\`sh
shield pack configure canonic/android --set 'app_packages=["com.example.app","com.example.app.debug"]'
\`\`\`

Without the setting, and for other apps, these commands ask.

### Still reviewed

- Server options that choose another server or listen on the network, such as
  \`-H\`, \`-P\`, \`-L\` and \`-a\`, and \`kill-server\`.
- APKs, push sources and pull destinations outside approved folders or in
  protected ones such as \`.git\` and \`.env\`.
- \`install-multi-package\`, \`sideload\`, \`bugreport\`, \`sync\`, \`emu\`, \`backup\`
  and \`restore\`.
- \`connect\`, \`pair\`, \`tcpip\`, \`root\`, \`unroot\`, \`remount\`, \`disable-verity\`,
  \`reboot\` and \`keygen\`.
- Port forwarding with other socket kinds, such as \`localabstract:\` or \`jdwp:\`.
- Emulator options that name files, wipe data, set a proxy or DNS, or pass
  QEMU options, such as \`-wipe-data\`, \`-datadir\`, \`-system\`, \`-http-proxy\` and
  \`-qemu\`.
- \`.bat\` and \`.cmd\` launchers, which can run other code first.

Inherited server settings such as \`ANDROID_SERIAL\` and \`ADB_SERVER_SOCKET\`
remain host configuration.

Other decisions follow [0.1.1](../0.1.1/README.md) and
[0.1.0](../0.1.0/README.md).

Generate with \`npm run build:pack -- android\`. Validate with
\`npm test -- --shield /absolute/path/to/shield tests/packs/android-device-queries.test.mjs\`.
`;

export async function build() {
  await mkdir(candidate, {recursive: true});
  await copyFile(new URL('LICENSE', previous), new URL('LICENSE', candidate));
  for (const file of await caseFileNames(previous)) await writeFile(new URL(file, candidate), await retainedCases(file));
  await writeFile(new URL('pack.yml', candidate), JSON.stringify(await androidDeviceQueriesPack()) + '\n');
  await writeFile(new URL('commands.json', candidate), JSON.stringify(await androidDeviceQueriesInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), candidate), JSON.stringify(deviceQueryCases, null, 2) + '\n');
  await writeFile(new URL('README.md', candidate), guide);
}

if (isMain(import.meta.url)) await build();
