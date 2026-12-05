# canonic/rust 0.2.8

Requires Shield `>=0.66.0, <1.0.0`.

Running a project's own Cargo build output by a relative path, such as
`target/debug/acme --version` or `packages/acme/target/release/acme`, asks in
every profile when the working folder is inside an approved writable folder.
The path must name a file directly in a `target/debug` or `target/release`
folder and cannot contain `.` or `..` segments or hidden folders. Without
this rule the request falls through to Baseline and is denied.

Absolute paths, paths that leave the working folder and outputs under
`deps/`, `build/` or `examples/` keep their previous decision. Shield cannot
yet check where an executable resolves, so this release asks rather than
matching `cargo run`'s decisions. Use `cargo run -- ARGS` for an Allow in
Loose and Recommended.

See [0.2.7](../0.2.7/README.md) for other commands, profiles and settings.

Generate with `node scripts/build-rust-build-output.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/rust-build-output.test.mjs`.
