// Independent expected decisions for Baseline 0.21.18, in the order loose,
// recommended, strict. Published rows hold whatever the files are; rows that
// need real files run in a test-owned project.
const allow = ['allow', 'allow', 'allow'];
const write = ['allow', 'allow', 'ask'];
const ask = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

const rows = [
  ['gzip-stdin', ['gzip', '-9'], allow],
  ['gzip-stdin-expand', ['gzip', '-d', '-c'], allow],
  ['gunzip-stdin', ['gunzip'], allow],
  ['zcat-stdin', ['zcat'], allow],
  ['gzip-outside', ['gzip', '-dc', '/outside/acme.gz'], deny],
  ['gzip-recursive', ['gzip', '-cr', 'docs'], deny],
  ['gzip-unknown-option', ['gzip', '-c', '--acme', 'README.md'], deny],
  ['mktemp-default', ['mktemp', '-d'], deny],
  ['mktemp-prefix', ['mktemp', '-d', '-t', 'acme'], deny],
  ['mktemp-parent-option', ['mktemp', '-d', '-p', '/outside', 'acme.XXXXXX'], deny],
  ['mktemp-outside', ['mktemp', '-d', '/outside/acme.XXXXXX'], deny],
  ['tar-list-outside', ['tar', '--list', '--file=/outside/acme.tar'], deny],
  ['tar-list-remote', ['tar', '--list', '--file=backup.example.com:acme.tar'], deny],
  ['tar-create-outside', ['tar', '-c', '--file=/outside/acme.tar', 'README.md'], deny],
  ['tar-extract-long', ['tar', '--extract', '--file', 'acme.tar'], ask],
];

export const projectRows = [
  ['tar-list-long', ['tar', '--list', '--file=acme.tar'], allow],
  ['tar-list-separate', ['tar', '-tv', '--file', 'acme.tar'], allow],
  ['tar-list-short', ['tar', '-tf', 'acme.tar'], allow],
  ['tar-create-long', ['tar', '--create', '--gzip', '--file=new.tar.gz', 'src'], allow],
  ['tar-list-missing', ['tar', '--list', '--file=missing.tar'], deny],
  ['tar-list-protected', ['tar', '--list', '--file=.ssh/acme.tar'], deny],
  ['tar-list-program', ['tar', '--list', '--file=acme.tar', '--to-command=sh'], deny],
  ['tar-list-both', ['tar', '-tf', 'acme.tar', '--file=../outside.tar'], deny],
  ['tar-list-both-reversed', ['tar', '--file=acme.tar', '-tf', '../outside.tar'], deny],
  ['tar-list-abbreviated', ['tar', '-tf', 'acme.tar', '--fil=../outside.tar'], deny],
  ['tar-create-both', ['tar', '-cf', 'new.tar', '--file=../outside.tar', 'src'], deny],
  ['tar-create-protected', ['tar', '-c', '--file=.git/new.tar', 'src'], deny],
  ['gzip-expand', ['gzip', '-dc', 'src/acme.gz'], allow],
  ['gzip-expand-long', ['gzip', '--decompress', '--stdout', 'src/acme.gz'], allow],
  ['gzip-expand-order', ['gzip', '-cd', '--', 'src/acme.gz'], allow],
  ['gzip-compress', ['gzip', '-9', '-c', 'src/first.txt'], allow],
  ['gzip-list', ['gzip', '-l', 'src/acme.gz'], allow],
  ['gzip-test', ['gzip', '-tv', 'src/acme.gz'], allow],
  ['gunzip-stdout', ['/usr/bin/gunzip', '-c', 'src/acme.gz'], allow],
  ['gzcat', ['gzcat', 'src/acme.gz', 'acme.gz'], allow],
  ['gzip-replace', ['gzip', '-d', 'src/acme.gz'], deny],
  ['gzip-replace-keep', ['gzip', '-k', 'src/first.txt'], deny],
  ['gunzip-replace', ['gunzip', 'src/acme.gz'], deny],
  ['gzip-protected', ['gzip', '-dc', '.ssh/acme.gz'], deny],
  ['gzip-protected-second', ['gzip', '-dc', 'src/acme.gz', '.ssh/acme.gz'], deny],
  ['gzip-parent', ['gzip', '-dc', '../acme.gz'], deny],
  ['mktemp-folder', ['mktemp', '-d', 'src/acme.XXXXXX'], write],
  ['mktemp-file', ['mktemp', 'src/acme.XXXXXX'], write],
  ['mktemp-current-folder', ['mktemp', '-d', 'XXXXXXXX'], write],
  ['mktemp-no-template', ['mktemp', '-d', 'src/acme'], deny],
  ['mktemp-template-folder', ['mktemp', '-d', 'src/XXXXXX/acme'], deny],
  ['mktemp-two', ['mktemp', '-d', 'src/a.XXXXXX', 'src/b.XXXXXX'], deny],
  ['mktemp-dry-run', ['mktemp', '-u', 'src/acme.XXXXXX'], deny],
  ['mktemp-parent', ['mktemp', '-d', '../acme.XXXXXX'], deny],
  ['mktemp-protected', ['mktemp', '-d', '.git/acme.XXXXXX'], deny],
];

export const casesFor = entries => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  entries.map(([name, argv, decisions]) => ({name: `local-files-${name}-${profile}`, profile, argv, expected: decisions[index]})))});
export const localFileCases = casesFor(rows);
