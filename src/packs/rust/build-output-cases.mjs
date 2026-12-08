// Independent expected decisions for Rust 0.2.8's project build outputs.
// Published cases use the fixture project as the working folder. Paths that
// depend on files on disk (symlinks, package folders) are checked in a
// test-owned project (rust-build-output.test.mjs).
const profiles = ['loose', 'recommended', 'strict'];

// [name, executable, arguments, covered]
export const buildOutputRequests = [
  ['debug-version', 'target/debug/acme', ['--version'], true],
  ['release-version', 'target/release/acme', ['--version'], true],
  ['dot-prefix', './target/debug/acme', [], true],
  ['package-debug', 'packages/acme/target/debug/acme', ['--project', '/tmp/x', 'setup', '--dry-run', '--json'], true],
  ['underscore-name', 'target/release/acme_cli', ['help'], true],
  // Paths a regex cannot place inside the project.
  ['absolute-outside', '/tmp/x/target/debug/acme', ['--version'], false],
  ['parent-folder', '../other/target/debug/acme', ['--version'], false],
  ['parent-segment', 'packages/../../other/target/debug/acme', ['--version'], false],
  ['hidden-folder', '.cache/target/debug/acme', ['--version'], false],
  // Other Cargo outputs: test harnesses, build scripts and examples.
  ['deps-output', 'target/debug/deps/acme-0123456789abcdef', [], false],
  ['build-script', 'target/debug/build/acme-0123456789abcdef/build-script-build', [], false],
  ['example-output', 'target/debug/examples/demo', [], false],
  ['custom-profile', 'target/bench/acme', [], false],
  ['target-triple', 'target/x86_64-unknown-linux-gnu/debug/acme', [], false],
  ['not-target', 'build/debug/acme', [], false],
  ['bare-name', 'acme', ['--version'], false],
];

// Without Baseline an unmatched request takes the evaluator's default Ask;
// with it, Baseline's fallback denies an unclassified executable.
export function rustBuildOutputCases(withBaseline = false) {
  return {
    schema_version: 1,
    cases: profiles.flatMap(profile => buildOutputRequests.map(([name, executable, args, covered]) => ({
      name: `build-output-${name}-${profile}`, profile,
      expected: covered || !withBaseline ? 'ask' : 'deny',
      input: { kind: 'argv', executable, arguments: args, original_input: {} },
    }))),
  };
}
