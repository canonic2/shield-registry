# Rust permissions 0.3.1

`--workspace` and `--bin` are now declared in Cargo's fallback path-checking
grammars (`*-cargo-unlisted` and `*-cargo-program`), so commands such as
`cargo tree --workspace`, `cargo clippy --locked --workspace --all-targets` and
`cargo build --locked --bin acme` are allowed without asking.

Previously, Shield's `unknown_options: skip` check treated `--workspace` as a
possible abbreviation of `--workspace-root` and `--bin` as a possible
abbreviation of `--binaries-metadata`. Declaring `--workspace` as a flag and
`--bin` as an optional-value option covers both `--bin NAME`/`--bin=NAME` and
flag uses such as `cargo init --bin`, while `--workspace-root` and
`--binaries-metadata` pointing outside approved folders continue to ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- rust`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-option-prefixes.test.mjs`.
