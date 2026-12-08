// Independent expectations for read-only Nextest forms. Rows are
// [name, argv, [loose, recommended, strict], variables?].
const allow = ['allow', 'allow', 'allow'];
const routine = ['allow', 'allow', 'ask'];
const ask = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const cargo = '/acme/.cargo/bin/cargo';
const rustup = '/acme/.cargo/bin/rustup';

export const nextestInspectCases = [
  ['version', ['cargo', 'nextest', '--version'], allow],
  ['version-short', ['cargo', 'nextest', '-V'], allow],
  ['help', ['cargo', 'nextest', '--help'], allow],
  ['help-short', ['cargo', 'nextest', '-h'], allow],
  ['leading-version', ['cargo', '--locked', 'nextest', '-V'], allow],
  ['toolchain-version', ['cargo', '+stable', 'nextest', '--version'], allow],
  ['rustup-version', ['rustup', 'run', 'stable', 'cargo', 'nextest', '--version'], allow],
  ['local-version', [cargo, 'nextest', '--version'], allow, {cargo_executable: [cargo]}],
  ['local-rustup-version', [rustup, 'run', 'stable', 'cargo', 'nextest', '-V'], allow, {rustup_executable: [rustup]}],
  ['version-protected-manifest', ['cargo', '--manifest-path', '.shield/Cargo.toml', 'nextest', '--version'], deny],
  ['version-with-subcommand', ['cargo', 'nextest', '--version', 'self', 'update'], ask],
  ['version-with-compiler-override', ['cargo', 'nextest', '--version', '--config', 'build.rustc="other"'], ask],
  ['self-update', ['cargo', 'nextest', 'self', 'update'], ask],
  ['show-config-version', ['cargo', 'nextest', 'show-config', 'version'], allow],
  ['show-config-version-options', ['cargo', 'nextest', 'show-config', 'version', '-P', 'ci', '--no-pager',
    '--color=never', '--override-version-check'], allow],
  ['show-config-project-file', ['cargo', 'nextest', 'show-config', '--config-file', '.config/nextest.toml', 'version'], allow],
  ['toolchain-show-config', ['cargo', '+nightly', 'nextest', 'show-config', 'version'], allow],
  ['show-config-outside-file', ['cargo', 'nextest', 'show-config', '--config-file', '/outside/nextest.toml', 'version'], deny],
  ['show-config-protected-file', ['cargo', 'nextest', 'show-config', '--user-config-file=.shield/nextest.toml', 'version'], deny],
  ['show-config-tool-file', ['cargo', 'nextest', 'show-config', '--tool-config-file', 'acme:/acme/nextest.toml', 'version'], ask],
  ['show-config-test-groups', ['cargo', 'nextest', 'show-config', 'test-groups'], ask],
  ['show-config-no-command', ['cargo', 'nextest', 'show-config'], ask],
  ['list-unchanged', ['cargo', 'nextest', 'list', '--locked'], routine],
  ['run-unchanged', ['cargo', 'nextest', 'run', '-p', 'acme'], routine],
].flatMap(([name, argv, outcomes, variables]) => ['loose', 'recommended', 'strict'].map((profile, index) => ({
  name: `nextest-inspect-${name}-${profile}`, profile, argv, expected: outcomes[index], ...(variables ? {variables} : {}),
})));
