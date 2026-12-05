const compiler = '/opt/rust/bin/rustc';
const rows = [
  ['short-verbose', ['rustc', '-vV'], 'allow'],
  ['short-version', ['rustc', '-V'], 'allow'],
  ['long-version', ['rustc', '--version'], 'allow'],
  ['long-verbose', ['rustc', '--version', '--verbose'], 'allow'],
  ['long-verbose-reversed', ['rustc', '--verbose', '--version'], 'allow'],
  ['bound-compiler', [compiler, '--version', '--verbose'], 'allow', {rustc_executable: compiler}],
  ['rustup', ['rustup', 'run', 'stable', 'rustc', '--version', '--verbose'], 'allow'],
  ['bound-rustup', ['/opt/rust/bin/rustup', 'run', 'stable', 'rustc', '--verbose', '--version'], 'allow',
    {rustup_executable: '/opt/rust/bin/rustup'}],
  ...['cfg', 'target-list', 'sysroot', 'host-tuple'].map(name => [`print-${name}`, ['rustc', '--print', name], 'allow']),
  ['compiler-input-with-version', ['rustc', '--version', '--verbose', 'src/main.rs'], 'ask'],
  ['compiler-output-with-version', ['rustc', '--version', '--verbose', '-o', 'out'], 'ask'],
  ['xtask-help', ['cargo', 'xtask', '--help'], 'ask'],
  ['xtask-install', ['cargo', 'xtask', 'install'], 'ask'],
];

export const rustVersionMetadataCases = {
  schema_version: 1,
  cases: ['loose', 'recommended', 'strict'].flatMap(profile => rows.map(([name, argv, expected, variables]) => ({
    name: `compiler-metadata-${name}-${profile}`, profile, argv, expected, ...(variables ? {variables} : {}),
  }))),
};
