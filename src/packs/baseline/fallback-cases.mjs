// Independent decisions for Baseline 0.21.20's fallbacks. A program no pack
// covers runs outside Strict; a form of a known tool Baseline can't parse asks.
const profiles = ['loose', 'recommended', 'strict'];

// [name, argv, loose, recommended, strict]
const invocations = [
  ['openssl-inspect', ['openssl', 'x509', '-inform', 'der', '-noout', '-subject', '-in', 'certificates/acme-ca.cer'], 'allow', 'allow', 'ask'],
  ['unknown-program', ['acme-deploy', '--target', 'staging'], 'allow', 'allow', 'ask'],
  ['unknown-absolute-program', ['/opt/acme/bin/acme-report', 'summary'], 'allow', 'allow', 'ask'],
  ['sed-unparsed', ['sed', '--acme-unknown', 's/a/b/', 'notes.txt'], 'ask', 'ask', 'ask'],
  ['make-unparsed', ['make', '--acme-unknown'], 'ask', 'ask', 'ask'],
  ['chmod-unparsed', ['chmod', '--acme-unknown', 'notes.txt'], 'ask', 'ask', 'ask'],
  // Programs Baseline has rules for, in a form it can't parse.
  ['rsync-unparsed', ['rsync', '--acme-unknown', 'src/', 'backup/'], 'ask', 'ask', 'ask'],
  ['bash-unparsed', ['bash', '--acme-unknown', 'build.sh'], 'ask', 'ask', 'ask'],
  ['sudo-unparsed', ['sudo', '--acme-unknown', 'make', 'install'], 'ask', 'ask', 'ask'],
  ['curl-unparsed', ['curl', '--acme-unknown', 'https://example.com'], 'ask', 'ask', 'ask'],
  // A shell or interpreter Baseline has no rules for runs inline code.
  ['dash-inline', ['dash', '-c', 'rm -rf build'], 'ask', 'ask', 'ask'],
  ['perl-inline', ['perl', '-e', 'unlink "notes.txt"'], 'ask', 'ask', 'ask'],
  // Shield's operator commands, and copies named like Shield, stay refused.
  ['shield-operator', ['shield', 'request', 'approve', 'request-a'], 'deny', 'deny', 'deny'],
  ['shield-copy', ['./shield', 'request', 'approve', 'request-a'], 'deny', 'deny', 'deny'],
  ['shield-renamed', ['shield-local', '--version'], 'deny', 'deny', 'deny'],
  // A known reader's protected target keeps its refusal.
  ['cat-credentials', ['cat', '.ssh/id_ed25519'], 'deny', 'deny', 'deny'],
];

export function fallbackCases() {
  return profiles.flatMap((profile, index) => invocations.map(([name, argv, ...decisions]) =>
    ({name: `fallback-${name}-${profile}`, profile, argv, expected: decisions[index]})));
}

// Retained fixture families whose Deny came from a fallback that changed,
// reviewed by family. These run programs no pack covers: Allow, Ask in Strict.
export const unknownProgramFamilies = ['base64-pipeline-downstream', 'base64-unknown-tool', 'effect-unknown-tool',
  'interface-address-custom-binary', 'other-command-with-listing-flags'];
// Forms of tools Baseline knows that it can't parse, or whose parsed form
// failed its path check and fell to the tool's fallback: they ask. The prompt
// names the target, including protected ones such as `wc -L .ssh/id_ed25519`.
export const unparsedFamilies = [
  ...['absolute-names', 'append', 'bsd-follow-links', 'change-directory', 'create-standard-output',
    'create-without-archive', 'dereference', 'exclude-from', 'files-from', 'incremental-snapshot', 'index-file',
    'list-without-archive', 'old-style-modes', 'remote-archive', 'remove-files', 'two-modes'].map(name => `archive-tar-${name}`),
  'digest-md5sum-check-long', 'digest-sha1-check-strict', 'digest-sha256-check',
  ...['checksum-list-abbreviation', 'checksum-outside', 'checksum-perl-override', 'checksum-protected', 'curl-unknown',
    'docker-unknown', 'hex-lazy-options', 'hex-option-after-file', 'hex-outside', 'hex-protected', 'hex-reverse',
    'node-unknown', 'npm-unknown', 'ps-unknown', 'sort-helper', 'sort-output', 'sort-protected-output',
    'tail-rotating', 'uniq-output', 'wc-list', 'wc-list-abbreviation', 'wc-protected', 'wc-unknown-outside',
    'xxd-output'].map(name => `effect-${name}`),
  ...['empty', 'extra', 'getpacket', 'missing', 'option', 'overlong', 'path'].map(name => `interface-address-${name}`),
  ...['data-directory', 'data-input-builtin', 'data-missing-value', 'data-outside', 'data-protected',
    'data-protected-operand', 'object-outside', 'other-unknown-option', 'output-file', 'output-file-attached',
    'output-file-leading', 'output-file-missing', 'two-variables'].map(name => `jq-${name}`),
  ...['gzip-outside', 'gzip-recursive', 'gzip-unknown-option', 'mktemp-default', 'mktemp-outside',
    'mktemp-parent-option', 'mktemp-prefix', 'tar-create-outside', 'tar-list-outside', 'tar-list-remote']
    .map(name => `local-files-${name}`),
  'loopback-ipv6-loopback',
  'pgrep-count-with-listing', 'pgrep-listing-without-pattern', 'pgrep-name-only-listing',
  ...['attached-value', 'empty', 'option-terminator', 'unknown-option'].map(name => `rsync-metadata-${name}`),
  'sed-address-malformed', 'sed-address-missing-end',
  ...['absolute-system', 'clears-noexec', 'clears-noexec-before-script', 'dash-stdin', 'inline', 'interactive',
    'login', 'outside-project', 'plus-option', 'protected-folder', 'stdin', 'trailing-arguments', 'two-scripts',
    'unlisted-option-name', 'unlisted-shopt', 'verbose'].map(name => `shell-syntax-bash-n-${name}`),
  'shell-syntax-dash-n', 'shell-syntax-sh-n-posix', 'shell-syntax-zsh-n-extglob',
  ...['missing-count', 'missing-namespace', 'nonnumeric-count', 'operand', 'unbounded-count', 'unknown-option',
    'zero-count'].map(name => `uuidgen-${name}`),
];

export const changedFamilies = [...unknownProgramFamilies, ...unparsedFamilies];

// The new decision for a retained row that expected Deny, or undefined.
export function changedDecision(row) {
  if (row.expected !== 'deny') return undefined;
  const family = row.name.replace(/-(loose|recommended|strict)$/, '');
  if (unknownProgramFamilies.includes(family)) return row.profile === 'strict' ? 'ask' : 'allow';
  if (unparsedFamilies.includes(family)) return 'ask';
  return undefined;
}
