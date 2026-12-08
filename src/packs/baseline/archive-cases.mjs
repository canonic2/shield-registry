// Independent expected decisions for Baseline's tar rules. Published cases
// avoid project paths: they cover forms refused or reviewed whatever the
// files are. Path checks run in a test-owned project
// (baseline-archives.test.mjs).
const profiles = ['loose', 'recommended', 'strict'];

export function archiveCases() {
  const literal = [
    // Each of these can run a program, reach a host, follow links out of the
    // checked trees, read an unchecked list, or write or delete other files.
    ['tar-compress-program', ['tar', '-I', 'acme-compress', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-compress-program-long', ['tar', '--use-compress-program=acme-compress', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-to-command', ['tar', '-xf', 'acme.tar', '--to-command=sh'], 'deny'],
    ['tar-checkpoint-action', ['tar', '--checkpoint=1', '--checkpoint-action=exec=sh', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-rsh-command', ['tar', '--rsh-command=/usr/bin/ssh', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-remote-archive', ['tar', '-czf', 'backup.example.com:acme.tar.gz', 'README.md'], 'deny'],
    ['tar-remove-files', ['tar', '--remove-files', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-incremental-snapshot', ['tar', '-g', 'acme.snar', '-cf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-index-file', ['tar', '--index-file=acme.idx', '-cvf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-absolute-names', ['tar', '-cPf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-dereference', ['tar', '-chf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-bsd-follow-links', ['tar', '-cLf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-files-from', ['tar', '-cf', 'acme.tar', '-T', 'files.txt'], 'deny'],
    ['tar-exclude-from', ['tar', '-cf', 'acme.tar', '-X', 'exclude.txt', 'README.md'], 'deny'],
    ['tar-change-directory', ['tar', '-cf', 'acme.tar', '-C', '/etc', 'passwd'], 'deny'],
    ['tar-create-without-archive', ['tar', '-cz', 'README.md'], 'deny'],
    ['tar-create-standard-output', ['tar', '-czf', '-', 'README.md'], 'deny'],
    ['tar-list-without-archive', ['tar', '-t'], 'deny'],
    ['tar-two-modes', ['tar', '-ctf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-append', ['tar', '-rf', 'acme.tar', 'README.md'], 'deny'],
    ['tar-old-style-modes', ['tar', 'czf', 'acme.tar.gz', 'README.md'], 'deny'],
    // Extraction writes members into the working folder and can replace files.
    ['tar-extract', ['tar', '-xzf', 'acme.tar.gz'], 'ask'],
    ['tar-extract-long', ['tar', '--extract', '--file=acme.tar'], 'ask'],
    ['tar-extract-directory', ['gtar', '-xf', 'acme.tar', '-C', 'build'], 'ask'],
  ];
  return profiles.flatMap(profile => literal.map(([name, [executable, ...args], expected]) => ({
    name: `archive-${name}-${profile}`, profile, expected,
    input: {kind: 'argv', executable, arguments: args, original_input: {}},
  })));
}

// Digest readers: standard input and string forms read no files; a check list
// names files outside the arguments.
export function digestCases() {
  const literal = [
    ['sha256-stdin', ['sha256sum'], 'allow'],
    ['sha512-tag-stdin', ['sha512sum', '--tag'], 'allow'],
    ['b2sum-length-stdin', ['b2sum', '-l', '256'], 'allow'],
    ['cksum-algorithm-stdin', ['cksum', '-a', 'sha256', '--untagged'], 'allow'],
    ['md5-string', ['md5', '-s', 'acme'], 'allow'],
    ['md5-quiet-string', ['md5', '-q', '-s', 'acme'], 'allow'],
    ['sha256-check', ['sha256sum', '-c', 'sums.txt'], 'deny'],
    ['md5sum-check-long', ['md5sum', '--check', 'sums.txt'], 'deny'],
    ['sha1-check-strict', ['sha1sum', '--strict', '-c', 'sums.txt'], 'deny'],
  ];
  return profiles.flatMap(profile => literal.map(([name, [executable, ...args], expected]) => ({
    name: `digest-${name}-${profile}`, profile, expected,
    input: {kind: 'argv', executable, arguments: args, original_input: {}},
  })));
}
