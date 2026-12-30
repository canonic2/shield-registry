// #162 and #165. The first two queries print public signing metadata. The
// quoted certificate selector must be a single argument.
import {actionSetting, allows, asks, settingCases} from './action-settings.mjs';
import {readable, regex, shell} from './allow-by-default.mjs';

const executables = ['security', '/usr/bin/security'];
const queries = [
  ['identities', ['find-identity', '-v', '-p', 'codesigning']],
  ['certificates', ['find-certificate', '-a', '-c', 'Apple Development', '-p']],
];

export const signingRules = queries.flatMap(([name, values]) => {
  const conditions = {domain: 'argv', executable: {one_of: executables}, arguments: {kind: 'exact', values}, cwd: readable.path};
  // An explicit Ask must also win when the Apple pack allows find-identity.
  return [
    {id: `read-signing-${name}`, conditions, decision: 'allow', when: allows('signing_metadata'),
      reason: 'List code signing identities or public Apple Development certificates.'},
    {id: `review-signing-${name}`, conditions, decision: 'ask', when: asks('signing_metadata'),
      reason: 'Review signing metadata that can identify a developer or team.'},
  ];
});

export const signingSettings = {
  signing_metadata: actionSetting(
    'Let the agent list macOS code signing identities and public Apple Development certificates without asking?',
    'These two lookups can reveal developer names and team identifiers. This choice does not cover passwords, keychain dumps or exports.'),
  provisioning_profiles: actionSetting(
    'Let the agent decode an app’s embedded provisioning profile without asking?',
    'The profile can list team and device identifiers. Only decoding an existing embedded.mobileprovision inside a readable .app bundle to standard output qualifies.'),
};

// #165. Check both the submitted name and the resolved file. A symlink
// called embedded.mobileprovision must not expose an unrelated file.
const bundle = String.raw`(?:[^/\r\n]+/)*[^/\r\n]+[.]app/embedded[.]mobileprovision`;
const profile = {
  domain: 'argv', executable: {one_of: executables}, cwd: readable.path,
  arguments: {kind: 'sequence', prefix: ['cms', '-D', '-i', regex(`/?${bundle}`)], rest: {kind: 'none'}},
};
const input = {
  grammar: {kind: 'options', prefix: ['cms'], flags: ['-D'], values: ['-i'], operands: false, require_all: ['-D', '-i']},
  options: {'-i': {kind: 'file', path: {...readable.path, match: regex(bundle),
    exclude: [...readable.path.exclude, ...['.ssh', '.aws', '.config/gcloud', '.kube'].map(path => ({root: 'read', path}))]}}},
};
signingRules.push({
  id: 'decode-embedded-profile', decision: 'allow', conditions: profile, when: allows('provisioning_profiles'),
  reason: 'Decode a built app’s embedded provisioning profile to standard output.',
  requirements: {argument_paths: input},
  on_unmet: {decision: 'ask', message: 'Name an existing embedded.mobileprovision in a readable .app bundle, away from protected files.'},
}, {
  id: 'review-embedded-profile', decision: 'ask', conditions: profile, when: asks('provisioning_profiles'),
  reason: 'Review the team and device identifiers in an embedded provisioning profile.',
});

export function signingMetadata(pack) {
  if (!pack.capabilities.includes('settings-v1')) pack.capabilities.push('settings-v1');
  if (!pack.capabilities.includes('argument-path-file-kind-v1')) pack.capabilities.push('argument-path-file-kind-v1');
  pack.settings = {...pack.settings, ...signingSettings};
  pack.rules.push(...signingRules);
}

const identities = 'security find-identity -v -p codesigning';
const sample = 'fixtures/ios/Sample.app/embedded.mobileprovision';
const decode = `security cms -D -i ${sample}`;
export const signingCases = ({baseline = false} = {}) => settingCases('signing', Object.keys(signingSettings), {
  follows: [...queries.flatMap(([name, args]) => executables.flatMap(executable => {
    const label = executable === 'security' ? name : `system-${name}`;
    const argv = [executable, ...args];
    const command = argv.map(word => word.includes(' ') ? `"${word}"` : word).join(' ');
    return [
      [label, {argv}, 'signing_metadata'],
      [`${label}-shell`, shell(command), 'signing_metadata'],
      ...baseline ? [[`${label}-pipeline`, shell(`${command} | awk '{print $1}'`), 'signing_metadata']] : [],
    ];
  })),
    ...executables.flatMap(executable => {
      const name = executable === 'security' ? 'profile' : 'system-profile';
      const command = `${executable} cms -D -i ${sample}`;
      return [
        [name, {argv: command.split(' ')}, 'provisioning_profiles'],
        [`${name}-shell`, shell(command), 'provisioning_profiles'],
        ...baseline ? [[`${name}-pipe`, shell(`${command} | awk '{print $1}'`), 'provisioning_profiles']] : [],
      ];
    }),
  ],
  always: [
    ['profile-missing', shell('security cms -D -i missing.app/embedded.mobileprovision'), 'ask'],
    ['profile-output', shell(`${decode} -o decoded.plist`), 'ask'],
    ['profile-extra', shell(`${decode} -D`), 'ask'],
    ['profile-sign', shell(`security cms -S -i ${sample}`), 'ask'],
    ['profile-outside', shell('security cms -D -i /outside/Test.app/embedded.mobileprovision'), 'ask'],
    ['profile-unbundled', shell('security cms -D -i fixtures/embedded.mobileprovision'), 'ask'],
    ['profile-second', shell(`${decode} -i ${sample}`), 'ask'],
    ['profile-input', shell('security cms -D -i fixtures/ios/Sample.app/certificate.p12'), 'ask'],
    ['other-selector', shell('security find-certificate -a -c "Apple Distribution" -p'), 'ask'],
    ['split-selector', shell('security find-certificate -a -c Apple Development -p'), 'ask'],
    ['certificate-keychain', shell('/usr/bin/security find-certificate -a -c "Apple Development" -p other.keychain'), 'ask'],
    ['change-trust', shell('security add-trusted-cert cert.pem'), 'ask'],
    // Apple has its own broader identity lookup. Baseline owns the secret
    // denials and the text filter at the end of each pipeline.
    ...baseline ? [
      ['profile-other', shell('security cms -D -i fixtures/profile.mobileprovision'), 'ask'],
      // Shield cannot verify an existing file while another stage might
      // change it. Its native read-only awk model only knows field prints.
      ['profile-concurrent', shell(`${decode} | awk 'NR==1{getline;print}'`), 'ask'],
      ['profile-print', shell(`${decode} | awk '{print > file}'`), 'ask'],
      ['profile-deny', shell(`${decode} | security dump-keychain`), 'deny'],
      ['other-policy', shell('security find-identity -v -p ssl-client'), 'ask'],
      ['identity-keychain', shell(`${identities} other.keychain`), 'ask'],
      ['extra-flag', shell(`${identities} -v`), 'ask'],
      ['different-executable', shell(`/bin/${identities}`), 'ask'],
      ['password', shell('security find-generic-password -w'), 'deny'],
      ['internet-password', shell('/usr/bin/security find-internet-password -w'), 'deny'],
      ['dump', shell('security dump-keychain'), 'deny'],
      ['export', shell('/usr/bin/security export -t identities'), 'deny'],
      ['filter-review', shell(`${identities} | awk '{print > file}'`), 'ask'],
      ['filter-denial', shell(`${identities} | security dump-keychain`), 'deny'],
    ] : [],
  ],
});
