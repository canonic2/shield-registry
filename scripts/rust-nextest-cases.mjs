const routine = ['allow', 'allow', 'ask'];
const executionOverride = ['ask', 'ask', 'ask'];
const deny = ['deny', 'deny', 'deny'];
const cargo = '/acme/.cargo/bin/cargo';
const variables = {cargo_executable: [cargo]};

export const nextestCases = [
  ['listener-backtrace', [cargo, 'nextest', 'run', '--locked', '--test', 'integration', '--stress-count', '12',
    '--no-fail-fast', '--config', 'env.RUST_BACKTRACE="1"', 'listener_test'], routine, variables],
  ['changed-filter-and-diagnostics', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="full"', '-E', 'test(runtime)',
    '--stress-duration=10s', '--no-input-handler', '--failure-output=final', '-P', 'default'], routine],
  ['leading-backtrace', ['cargo', '--config', 'env.RUST_BACKTRACE="0"', 'nextest', 'run', '--no-run'], routine],
  ['toolchain-backtrace', ['cargo', '+stable', 'nextest', 'run', '--config', 'env.RUST_LIB_BACKTRACE="1"', '--locked'], routine],
  ['rustup-backtrace', ['rustup', 'run', 'stable', 'cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="full"'], routine],
  ['reporting-options', ['cargo', 'nextest', 'run', '--max-progress-running=0', '--flaky-result=pass', '--no-pager'], routine],
  ['backtrace-does-not-cover-compiler', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '--config=build.rustc="other"'], executionOverride],
  ['compiler-before-operation', ['cargo', '--config=build.rustc="other"', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"'], executionOverride],
  ['backtrace-does-not-cover-runner', ['cargo', 'nextest', 'run', '--config', 'target.aarch64-apple-darwin.runner="other"'], executionOverride],
  ['backtrace-does-not-cover-debugger', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '--debugger=other'], executionOverride],
  ['backtrace-does-not-cover-other-command', ['cargo', 'build', '--config=env.RUST_BACKTRACE="1"'], executionOverride],
  ['backtrace-does-not-cover-response-file', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '@other'], executionOverride],
  ['unknown-config-after-delimiter', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '--', '--config=build.rustc="other"'], executionOverride],
  ['backtrace-protected-target', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '--target-dir=.shield'], deny],
  ['backtrace-outside-target-spec', ['cargo', 'nextest', 'run', '--config=env.RUST_BACKTRACE="1"', '--target=/outside/custom.json'], deny],
].flatMap(([name, argv, outcomes, bindings]) => ['loose', 'recommended', 'strict'].map((profile, index) => ({
  name: `nextest-${name}-${profile}`, profile, argv, expected: outcomes[index], ...(bindings ? {variables: bindings} : {}),
})));
