# Rust permissions 0.2.6

Requires Shield `>=0.66.0, <1.0.0`.

The exact compiler identity query `rustc -vV` is allowed in every profile,
including the existing executable bindings and rustup routes.

Loose and Recommended allow `env RUST_BACKTRACE=1 cargo nextest run` and
`RUST_BACKTRACE=1 cargo nextest run` when the Nextest command meets the
existing path and argument checks. Shield checks the assignment on the
Cargo rule. The launcher form uses literal assignments with no env options.

To set a different supported backtrace mode, use the existing Nextest form
`cargo nextest run --config 'env.RUST_BACKTRACE="full"'`.

See [Rust 0.2.5](../0.2.5/README.md) for profiles and other commands.

Generate with `node scripts/build-rust-command-environment.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/rust-command-environment.test.mjs`.
