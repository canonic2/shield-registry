// Independent decisions for Baseline 0.21.25 checksums beside other commands.
// A string is a Bash command, an array an argv.
//
// Shield's hook reports its environment for every command in a request, but
// `test-pack` only does for a request with one command. `shasum` needs its Perl
// variables unset, so it asks here in any longer request, whatever its rule
// says. Its rows run it alone; the digest tools cover the longer requests.
const rows = [
  // Shield can't know which files exist once another command may change them.
  ['build-piped', 'cargo build --locked 2>&1 | tail -2; sha256sum target/debug/acme', 'allow'],
  ['build-sha256sum', 'cargo build --locked; sha256sum target/debug/acme', 'allow'],
  ['build-md5', 'cargo build --locked && md5 -q target/debug/acme', 'allow'],
  // A missing file is the tool's own error.
  ['missing-shasum', 'shasum -a 256 target/debug/acme', 'allow'],
  ['missing-sha256sum', ['sha256sum', 'target/debug/acme'], 'allow'],
  // The file still has to be in an approved, unprotected folder.
  ['outside-shasum', 'shasum -a 256 /outside/acme', 'ask'],
  ['protected-shasum', 'shasum -a 256 .ssh/acme', 'ask'],
  ['build-outside', 'cargo build --locked; sha256sum /outside/acme', 'ask'],
  ['build-parent', 'cargo build --locked; sha256sum ../acme', 'ask'],
  ['build-protected', 'cargo build --locked; sha256sum .ssh/id_ed25519', 'ask'],
  ['one-outside', ['sha256sum', 'README.md', '/outside/acme'], 'ask'],
  // Checksum lists name files Shield can't check.
  ['check-shasum', 'shasum -c sums.txt', 'ask'],
  ['build-check', 'cargo build --locked; sha256sum -c sums.txt', 'ask'],
  // shasum is a Perl program, so Perl variables can load code into it.
  ['perl-shasum', 'PERL5OPT=-Macme shasum -a 256 target/debug/acme', 'ask'],
];

const input = command => Array.isArray(command)
  ? {kind: 'argv', executable: command[0], arguments: command.slice(1), original_input: {}}
  : {kind: 'shell', dialect: 'bash', dialect_version: null, source: command, original_input: {}};
export const checksumCases = {schema_version: 2,
  cases: rows.map(([name, command, expected]) => ({name: `checksum-${name}`, expected, input: input(command)}))};
