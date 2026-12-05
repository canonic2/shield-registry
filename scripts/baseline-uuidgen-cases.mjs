// Independent expectations for uuidgen. macOS uuidgen accepts only -hdr; util-linux
// uuidgen selects the UUID kind and format, and every documented option writes UUIDs
// to stdout with no file, network or process effects.
export function uuidgenCases() {
  const invocations = [
    ['plain', [], 'allow'],
    ['random', ['-r'], 'allow'],
    ['time', ['-t'], 'allow'],
    ['random-long', ['--random'], 'allow'],
    ['time-long', ['--time'], 'allow'],
    ['header', ['-hdr'], 'allow'],
    ['hex', ['-r', '-x'], 'allow'],
    ['time-v7', ['-7'], 'allow'],
    ['time-v6-long', ['--time-v6'], 'allow'],
    ['md5-name', ['--md5', '--namespace', '@dns', '--name', 'example.com'], 'allow'],
    ['sha1-name', ['-s', '-n', '@url', '-N', 'https://example.com/a b'], 'allow'],
    ['count', ['-r', '-C', '3'], 'allow'],
    ['count-long', ['--count', '10'], 'allow'],
    ['help', ['--help'], 'allow'],
    ['version', ['-V'], 'allow'],
    ['operand', ['out.txt'], 'deny'],
    ['unknown-option', ['--output', 'out.txt'], 'deny'],
    ['missing-namespace', ['--md5', '-n'], 'deny'],
    ['missing-count', ['-C'], 'deny'],
    ['zero-count', ['-C', '0'], 'deny'],
    ['unbounded-count', ['-C', '100000'], 'deny'],
    ['nonnumeric-count', ['--count', 'many'], 'deny'],
  ];
  const executables = [['', 'uuidgen'], ['usr-bin-', '/usr/bin/uuidgen'], ['bin-', '/bin/uuidgen']];
  return ['loose', 'recommended', 'strict'].flatMap(profile => [
    ...invocations.map(([name, args, expected]) =>
      ({name: `uuidgen-${name}-${profile}`, profile, argv: ['uuidgen', ...args], expected})),
    ...executables.slice(1).map(([prefix, executable]) =>
      ({name: `uuidgen-${prefix}plain-${profile}`, profile, argv: [executable], expected: 'allow'})),
  ]);
}
