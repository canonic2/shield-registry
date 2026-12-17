// Independent decisions for Baseline 0.21.22 tar listings, in the order loose,
// recommended, strict. Published rows hold whatever the files are; project rows
// need the files the test creates. A string is a Bash command, an array an argv.
const allow = ['allow', 'allow', 'allow'];
const ask = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];

const rows = [
  // Listing reads only the named archive, in every spelling of the options.
  ['bundled', ['tar', '-tvzf', 'acme.tar.gz'], allow],
  ['long', ['tar', '--list', '--verbose', '--gzip', '--file', 'acme.tar.gz'], allow],
  ['bsdtar', ['/usr/bin/bsdtar', '-tzf', 'acme.tar.gz'], allow],
  // Shield can't know which files exist while other commands run beside it.
  ['head', 'tar -tvzf acme.tar.gz | head -40', allow],
  ['long-count', 'tar --list --file=acme.tar.gz | wc -l', allow],
  ['after-listing', 'ls -l acme.tar.gz && tar -tvzf acme.tar.gz', allow],
  // The archive still has to be in an approved folder.
  ['outside', ['tar', '-tvzf', '/outside/acme.tar.gz'], ask],
  ['outside-long', ['tar', '--list', '--file=/outside/acme.tar.gz'], ask],
  ['outside-head', 'tar -tvzf /outside/acme.tar.gz | head -40', ask],
  ['parent', ['tar', '-tzf', '../acme.tar.gz'], ask],
  ['protected', ['tar', '-tzf', '.ssh/acme.tar.gz'], ask],
  ['protected-head', 'tar -tzf .ssh/acme.tar.gz | head -40', ask],
  ['remote', ['tar', '-tzf', 'backup.example.com:acme.tar.gz'], ask],
  // Options that run a program or read another file keep their decisions.
  ['program', ['tar', '-tzf', 'acme.tar.gz', '--to-command=sh'], deny],
  ['program-head', 'tar -I acme-expand -tf acme.tar.gz | head -40', deny],
  ['files-from', ['tar', '-tzf', 'acme.tar.gz', '-T', '/outside/names.txt'], ask],
  ['both-archives', ['tar', '-tf', 'acme.tar.gz', '--file=/outside/acme.tar.gz'], ask],
  // Printing the version touches no archive. Anything added to it is decided as before.
  ['version', ['tar', '--version'], allow],
  ['version-bsdtar', ['/usr/bin/bsdtar', '--version'], allow],
  ['version-gtar', ['gtar', '--version'], allow],
  ['version-chained', 'ls -l acme.tar.gz; tar --version | head -1', allow],
  ['version-extract', ['tar', '--version', '-xf', 'acme.tar.gz'], ask],
  ['version-program', ['tar', '--version', '--to-command=sh'], deny],
  // Extraction still writes files, alone or in a pipeline.
  ['extract', ['tar', '-xvzf', 'acme.tar.gz'], ask],
  ['extract-head', 'tar -xvzf acme.tar.gz | head -40', ask],
];

export const projectRows = [
  ['linked-outside', ['tar', '-tzf', 'linked.tar.gz'], ask],
  ['linked-outside-head', 'tar -tzf linked.tar.gz | head -40', ask],
  ['absolute-head', root => `tar -tvzf ${root}/acme.tar.gz | head -40`, allow],
];

const input = command => Array.isArray(command)
  ? {kind: 'argv', executable: command[0], arguments: command.slice(1), original_input: {}}
  : {kind: 'shell', dialect: 'bash', dialect_version: null, source: command, original_input: {}};
export const casesFor = (entries, root) => ({schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) => entries.map(([name, command, decisions]) => ({
    name: `tar-listing-${name}-${profile}`, profile, expected: decisions[index],
    input: input(typeof command === 'function' ? command(root) : command)})))});
export const tarListingCases = casesFor(rows);
