# Rust permissions 0.3.2

## `rustfmt --help=TOPIC`, stdout `--print-config`, and `--config skip_children=true`

- `rustfmt --help=TOPIC` and `rustfmt -h=TOPIC` (such as `rustfmt --help=config`)
  are now allowed across direct `rustfmt`, `rustup run TOOLCHAIN rustfmt`, and
  configured local executables.
- `rustfmt --print-config default|minimal|current` (and `--print-config=MODE`)
  without a path operand prints configuration to standard output and is now
  allowed from approved readable folders.
- `rustfmt --config skip_children=true` and `--config=skip_children=true` (with
  optional `--edition`, `--check`, `-v`/`--verbose`, `-q`/`--quiet`) are now
  allowed on `.rs` files inside approved write folders across direct, `rustup run`,
  and local-executable routes, while other `--config` values, `--config-path`,
  `-Z`, `@file`, and `--print-config MODE FILE` continue to ask and outside or
  protected `.rs` files remain denied.

## Long Cargo and Nextest non-path option values

- Non-path Cargo and Nextest value options (such as `-E`, `--filter-expr`,
  `--filterset`, `-p`/`--package`, `--features`, `--profile`, `--test-threads`,
  `--status-level`, `--final-status-level`, and optional target selectors
  `--test`, `--example`, `--bench`) are now declared in the twelve Cargo
  fallback `argument_paths` grammars (`*-cargo-unlisted` and `*-cargo-program`),
  so `cargo nextest run -E '...'` expressions longer than 255 bytes are no longer
  validated as filesystem paths while `--manifest-path`, `--target-dir`,
  `--workspace-root`, and outside or protected file operands continue to ask.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- rust`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-rustfmt-help.test.mjs`.
