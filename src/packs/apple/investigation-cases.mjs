// Independent examples and boundaries; no policy imports.
const rows = [
  ['syslog-interruption', ['idevicesyslog', '-u', '00008101-EXAMPLE000000001', '--no-colors', '-m', 'Interruption']],
  ['syslog-audio', ['idevicesyslog', '--udid=ExampleDevice', '--match', 'AudioPlayer', '--exit']],
  ['syslog-process', ['idevicesyslog', '-p', 'Acme|ReportCrash', '-q', '-K']],
  ['syslog-output', ['idevicesyslog', '-m', 'AudioPlayer', '-o', 'reports/device.log']],
  ['syslog-pids', ['idevicesyslog', 'pidlist', '-u', 'ExampleDevice']],
  ['device-ids', ['idevice_id', '-l']], ['network-ids', ['idevice_id', '--network']],
  ['device-name', ['idevicename', '-u', 'ExampleDevice']], ['device-name-default', ['idevicename']],
  ['device-info', ['ideviceinfo', '--simple', '--key', 'ProductVersion']],
  ['device-info-xml', ['ideviceinfo', '-s', '-u', 'ExampleDevice', '-x']],
  ['sim-boot', ['simctl', 'boot', 'ExampleDevice']], ['sim-boot-wait', ['simctl', 'bootstatus', 'booted', '-b']],
  ['sim-stop', ['simctl', 'shutdown', 'booted']], ['sim-app', ['simctl', 'appinfo', 'booted', 'com.example.acme']],
  ['sim-apps', ['simctl', 'listapps', 'booted']], ['sim-container', ['simctl', 'get_app_container', 'booted', 'com.example.acme', 'data']],
  ['sim-install', ['simctl', 'install', 'booted', 'build/Acme.app']],
  ['sim-launch', ['simctl', 'launch', '--terminate-running-process', 'booted', 'com.example.acme']],
  ['sim-terminate', ['simctl', 'terminate', 'booted', 'com.example.acme']],
  ['sim-screenshot', ['simctl', 'io', 'booted', 'screenshot', 'captures/screen.png']],
  ['sim-screenshot-png', ['simctl', 'io', 'booted', 'screenshot', '--type=png', 'captures/screen.png']],
  ...['apps', 'ddiServices', 'details', 'displays', 'files', 'lockState', 'processes'].map(op =>
    [`device-${op}`, ['devicectl', 'device', 'info', op, '--device', 'ExampleDevice']]),
  ['device-json', ['devicectl', '-j', 'reports/device.json', 'device', 'info', 'processes', '--device', 'ExampleDevice']],
  ['traces-devices', ['xctrace', 'list', 'devices']], ['traces-templates', ['xctrace', 'list', 'templates']],
  ['results-summary', ['xcresulttool', 'get', 'test-results', 'summary', '--path', 'build/Acme.xcresult']],
  ['results-tests', ['xcresulttool', 'get', 'test-results', 'tests', '--path', 'build/Acme.xcresult', '--compact']],
  ['results-meta', ['xcresulttool', 'metadata', 'get', '--path', 'build/Acme.xcresult']],
  ['coverage-report', ['xccov', 'view', '--report', 'build/Acme.xcresult']],
  ['coverage-json', ['xccov', 'view', '--report', '--json', 'build/Acme.xcresult']],
  ['signature-display', ['codesign', '--display', '--entitlements', '-', 'build/Acme.app']],
  ['signature-verify', ['codesign', '--verify', '--deep', 'build/Acme.app']],
  ['symbols-uuid', ['dwarfdump', '--uuid', 'build/Acme.dSYM']],
  ['binary-libraries', ['otool', '-L', 'build/Acme']], ['binary-headers', ['otool', '-hv', 'build/Acme']],
  ['binary-archs', ['lipo', '-archs', 'build/Acme']], ['binary-info', ['lipo', '-info', 'build/Acme']],
  ['keychain-list', ['security', 'list-keychains']], ['keychain-domain', ['security', 'list-keychains', '-d', 'user']],
  ['keychain-default', ['security', 'default-keychain']], ['keychain-login', ['security', 'login-keychain']],
  ['signing-identities', ['security', 'find-identity', '-v', '-p', 'codesigning']],
  ['profile-decode', ['security', 'cms', '-D', '-i', 'fixtures/profile.mobileprovision']],
];
const review = ['ask', 'ask', 'deny'];
const ask = ['ask', 'ask', 'ask'];
const boundaries = [
  ['syslog-unknown', ['idevicesyslog', '--future-output', '/outside/log'], review],
  ['syslog-archive', ['idevicesyslog', 'archive', '/outside/archive.tar'], review],
  ['syslog-outside', ['idevicesyslog', '-o/outside/log'], ask],
  ['syslog-protected', ['idevicesyslog', '--output=.shield/log'], ask],
  ['syslog-repeated', ['idevicesyslog', '-o', 'reports/log', '--output', '/outside/log'], ask],
  ['syslog-missing', ['idevicesyslog', '-m'], review],
  ['device-rename', ['idevicename', 'NewName'], review],
  ['device-pairing', ['ideviceinfo', '-k', 'ProductVersion'], review],
  ['sim-install-outside', ['simctl', 'install', 'booted', '/outside/Acme.app'], ask],
  ['sim-set-outside', ['simctl', '--set', '/outside/simulators', 'boot', 'ExampleDevice'], ask],
  ['sim-screenshot-outside', ['simctl', 'io', 'booted', 'screenshot', '/outside/screen.png'], ask],
  ['keychain-change', ['security', 'list-keychains', '-s', 'build/acme.keychain'], review],
  ['keychain-secret', ['security', 'find-generic-password', '-w', '-s', 'acme'], review],
  ['profile-output', ['security', 'cms', '-D', '-i', 'fixtures/profile.mobileprovision', '-o', '/outside/profile'], review],
  ['profile-input', ['security', 'cms', '-D', '-i', '/outside/profile'], ask],
  ['profile-no-decode', ['security', 'cms', '-i', 'fixtures/profile.mobileprovision'], review],
  ['sim-launch-program', ['simctl', 'launch', 'booted', 'com.example.acme', '--script', '/outside/script'], review],
  ['sim-spawn-shell', ['simctl', 'spawn', 'booted', 'sh', '-c', 'true'], review],
  ['sim-shutdown-all', ['simctl', 'shutdown', 'all'], review],
  ['device-output-outside', ['devicectl', 'device', 'info', 'apps', '--device', 'ExampleDevice', '-j/outside/apps.json'], ask],
  ['device-output-protected', ['devicectl', '-l', '.git/log', 'device', 'info', 'details'], ask],
  ['device-filter', ['devicectl', 'device', 'info', 'apps', '--filter', 'name BEGINSWITH Acme'], review],
  ['results-outside', ['xcresulttool', 'get', 'test-results', 'summary', '--path', '/outside/Acme.xcresult'], ask],
  ['results-missing', ['xcresulttool', 'get', 'test-results', 'summary'], review],
  ['coverage-outside', ['xccov', 'view', '--report', '/outside/Acme.xcresult'], ask],
  ['sign', ['codesign', '--sign', '-', 'build/Acme.app'], review],
  ['sign-and-display', ['codesign', '--display', '--sign', '-', 'build/Acme.app'], review],
  ['entitlements-file', ['codesign', '--display', '--entitlements', '/outside/out', 'build/Acme.app'], review],
  ['signature-outside', ['codesign', '--verify', '/outside/Acme.app'], ask],
  ['binary-outside', ['otool', '-L', '/outside/Acme'], ask],
  ['binary-write', ['lipo', '-create', 'build/Acme', '-output', 'build/Fat'], review],
  ['symbol-write', ['dwarfdump', '--uuid', '--out-file', '/outside/symbols', 'build/Acme'], review],
  ['symbol-unknown', ['dwarfdump', 'future-operation'], review],
  ['build-code', ['xcodebuild', 'build', '-scheme', 'Acme'], review],
  ['swift-code', ['swift', 'test'], review], ['pod-code', ['pod', 'install'], review],
];

// These retained 0.1.1 examples intentionally acquire the new decision.
export const changedInvocations = [
  ['simctl', 'appinfo', 'booted', 'com.example.acme'], ['simctl', 'boot', 'ExampleDevice'],
  ['simctl', 'get_app_container', 'booted', 'com.example.acme', 'data'],
  ['simctl', 'install', 'booted', 'build/Acme.app'], ['simctl', 'launch', 'booted', 'com.example.acme'],
  ['simctl', 'listapps', 'booted'], ['simctl', 'terminate', 'booted', 'com.example.acme'],
  ...['apps', 'ddiServices', 'details', 'displays', 'files', 'lockState', 'processes'].map(op =>
    ['devicectl', 'device', 'info', op, '--device', 'ExampleDevice']),
  ['xctrace', 'list', 'devices'], ['codesign', '--verify', '--deep', 'build/Acme.app'],
  ['codesign', '--display', '--entitlements', '-', 'build/Acme.app'],
  ['xcresulttool', 'get', 'test-results', 'summary', '--path', 'build/Acme.xcresult'],
  ['xcresulttool', 'metadata', 'get', '--path', 'build/Acme.xcresult'],
  ['xccov', 'view', '--report', 'build/Acme.xcresult'], ['dwarfdump', '--uuid', 'build/Acme.dSYM'],
  ['simctl', 'io', 'booted', 'screenshot', 'captures/screen.png'],
  ['security', 'list-keychains'], ['security', 'default-keychain'], ['security', 'login-keychain'],
  ['security', 'find-identity', '-v', '-p', 'codesigning'],
  ['security', 'cms', '-D', '-i', 'fixtures/profile.mobileprovision'],
];
export function retainedDecision(argv, profile, original) {
  const direct = argv?.[0] === 'xcrun' ? argv.slice(1) : argv;
  return changedInvocations.some(args => JSON.stringify(args) === JSON.stringify(direct))
    ? profile === 'strict' ? 'ask' : 'allow' : original;
}
const expanded = [...rows.map(([name, argv]) => [name, argv, ['allow', 'allow', 'ask']]), ...boundaries];
for (const [name, argv, expected] of [...expanded]) {
  if (argv[0].startsWith('idevice')) continue;
  for (const run of [[], ['-r'], ['--run']]) expanded.push([`xcrun-${run.join('')}-${name}`, ['xcrun', ...run, ...argv], expected]);
}
for (const path of ['/usr/bin/', '/usr/local/bin/', '/opt/homebrew/bin/'])
  expanded.push([`installed-${path}`, [path + 'idevicesyslog', '-m', 'AudioPlayer'], ['allow', 'allow', 'ask']]);
export const investigationCases = {schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  expanded.map(([name, argv, expected]) => ({name: `${name}-${profile}`, profile, argv, expected: expected[index]})))};
