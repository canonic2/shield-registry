# canonic/rust 0.2.10

Requires Shield `>=0.73.0, <1.0.0`.

Direct execution of an existing Cargo binary under `target/debug` or
`target/release` asks in all profiles. Absolute and relative paths qualify
when the launch directory is writable and the resolved executable is in an
approved write root, outside protected paths, with `Cargo.toml` beside its
`target` directory. Unverified paths fall through to the host policy.

Shield 0.73.0 supports executable-location checks for Ask and Deny. The host
can resolve the path again at launch, so matching `cargo run`'s Allow needs
additional engine support.

See [0.2.9](../0.2.9/README.md) for other decisions.

Generate with `node scripts/build-rust-verified-build-output.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/rust-verified-build-output.test.mjs`.
