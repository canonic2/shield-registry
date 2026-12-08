const changed = new Map([
  ['cat-unsupported', 'allow'],
  ['base64-unknown-tool', 'deny'],
  ['base64-pipeline-downstream', 'deny'],
  ['loopback-ipv6-loopback', 'deny'],
  ['sed-address-malformed', 'deny'],
  ['sed-address-missing-end', 'deny'],
  ['jq-two-variables', 'deny'],
  ['jq-object-outside', 'deny'],
  ['pgrep-name-only-listing', 'deny'],
  ['pgrep-count-with-listing', 'deny'],
  ['pgrep-listing-without-pattern', 'deny'],
  ['other-command-with-listing-flags', 'deny'],
  ['interface-address-missing', 'deny'],
  ['interface-address-empty', 'deny'],
  ['interface-address-extra', 'deny'],
  ['interface-address-option', 'deny'],
  ['interface-address-path', 'deny'],
  ['interface-address-overlong', 'deny'],
  ['interface-address-custom-binary', 'deny'],
  ['interface-address-getpacket', 'deny'],
  ['rsync-metadata-empty', 'deny'],
  ['rsync-metadata-attached-value', 'deny'],
  ['rsync-metadata-unknown-option', 'deny'],
  ['rsync-metadata-option-terminator', 'deny'],
]);

export function updateBaselineEffectExpectations(document) {
  for (const item of document.cases) {
    const base = item.name.slice(0, -(item.profile.length + 1));
    if (changed.has(base)) item.expected = changed.get(base);
    // Shield's shell administration goes through the operator interface or
    // reviewed MCP tools. The normal metadata cases already expect Allow.
    if (base.startsWith('shield-cli-') && item.expected === 'ask') item.expected = 'deny';
  }
  return document;
}

export function baselineEffectCases() {
  const literal = [
    ['wc-output', ['wc', '-L', 'README.md'], 'allow'],
    ['wc-unknown', ['wc', '-l', '-r', 'src', 'README.md'], 'allow'],
    ['wc-unknown-cluster', ['wc', '-lr', 'README.md'], 'allow'],
    ['wc-unknown-outside', ['wc', '-r', '../outside.txt'], 'deny'],
    ['wc-protected', ['wc', '-L', '.ssh/id_ed25519'], 'deny'],
    ['wc-list', ['wc', '--files0-from=list.txt'], 'deny'],
    ['wc-list-abbreviation', ['wc', '--files0=-'], 'deny'],
    ['wc-encoder', ['wc', '--libxo', 'encoder=example', 'README.md'], 'deny'],
    ['wc-encoder-after-terminator', ['wc', '--', '--libxo=encoder=example', 'README.md'], 'deny'],
    ['head-long-count', ['head', '--lines', '2', 'README.md'], 'allow'],
    ['tail-rotating', ['tail', '-F', 'README.md'], 'deny'],
    ['tail-rotating-obsolete', ['tail', '+10lF', 'README.md'], 'deny'],
    ['cut-format', ['cut', '--complement', '-f', '1', 'README.md'], 'allow'],
    ['sort-format', ['sort', '--debug', 'README.md'], 'allow'],
    ['sort-output', ['sort', '-no../outside.txt', 'README.md'], 'deny'],
    ['sort-approved-output', ['sort', '-n', '-o', 'result.txt', 'README.md'], 'ask'],
    ['sort-protected-output', ['sort', '-o', '.git/config', 'README.md'], 'deny'],
    ['sort-helper', ['sort', '--compress-prog=example', 'README.md'], 'deny'],
    ['uniq-output', ['uniq', 'README.md', '../outside.txt'], 'deny'],
    ['xxd-output', ['xxd', 'README.md', 'result.bin'], 'deny'],
    ['ls-recursive-outside', ['ls', '-R', '../outside'], 'deny'],
    ['ls-recursive-protected', ['ls', '-R', '.ssh'], 'deny'],
    ['ls-recursive-follow-links', ['ls', '-RL', 'src'], 'deny'],
    ['unknown-tool', ['acme-unknown', '--version'], 'deny'],
    ['npm-unknown', ['npm', 'acme-unknown'], 'deny'],
    ['curl-unknown', ['curl', '--acme-unknown'], 'deny'],
    ['docker-unknown', ['docker', 'acme-unknown'], 'deny'],
    ['ps-unknown', ['ps', '--acme-unknown'], 'deny'],
    ['node-unknown', ['node', '--acme-unknown'], 'deny'],
    ['npm-install', ['npm', 'install', 'example'], 'ask'],
    ['make-explicit-program', ['make', '-f', 'other.mk'], 'ask'],
    ['awk-explicit-program', ['awk', '-f', 'example.awk'], 'ask'],
    ['checksum-format', ['shasum', '--algorithm=512', '--tag', 'README.md'], 'allow'],
    ['checksum-stdin', ['shasum', '-a256'], 'allow'],
    ['checksum-protected', ['shasum', '-a', '256', '.ssh/id_ed25519'], 'deny'],
    ['checksum-outside', ['shasum', '-a', '256', '../README.md'], 'deny'],
    ['checksum-list-abbreviation', ['shasum', '--che', 'README.md'], 'deny'],
    ['hex-file', ['xxd', '-p', '-l16', 'README.md'], 'allow'],
    ['hex-stdin', ['xxd', '-p', '-l', '512'], 'allow'],
    ['hex-protected', ['xxd', '-p', '.ssh/id_ed25519'], 'deny'],
    ['hex-outside', ['xxd', '-p', '../README.md'], 'deny'],
    ['hex-reverse', ['xxd', '-r', 'README.md'], 'deny'],
    ['hex-lazy-options', ['xxd', '-pl', '16', 'README.md'], 'deny'],
    ['hex-option-after-file', ['xxd', 'README.md', '-p'], 'deny'],
  ];
  const shell = [
    ['reader-pipeline', 'printf "a\\n" | wc -L', 'allow'],
    ['reader-redirection', 'wc -L README.md > ../outside.txt', 'deny'],
    ['checksum-file', 'shasum -a 256 README.md', 'allow'],
    ['checksum-perl-override', 'PERL5OPT=-w shasum -a 256 README.md', 'deny'],
    ['hex-pipeline', 'printf "example" | xxd -p -l 512', 'allow'],
  ];
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...literal.map(([name, [executable, ...args], expected]) => ({name: `effect-${name}-${profile}`, profile, expected,
      input: {kind: 'argv', executable, arguments: args, original_input: {}}})),
    ...shell.map(([name, source, expected]) => ({name: `effect-${name}-${profile}`, profile, expected,
      input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {}}})),
  ]);
}
