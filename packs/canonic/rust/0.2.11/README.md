# canonic/rust 0.2.11

Requires Shield `>=0.73.0, <1.0.0`.

`cargo nextest --version`, `-V`, `--help` and `-h` are allowed in every
profile, through Cargo, a `+toolchain`, `rustup run` and reviewed local
executables, from an approved writable folder.

`cargo nextest show-config version` is allowed in every profile. Its
`--manifest-path`, `--config-file` and `--user-config-file` must be inside
approved read folders and outside protected files. `--tool-config-file` and
`show-config test-groups`, which builds and lists tests, still ask.

`cargo nextest list` keeps the decisions of `cargo nextest run`.

See [0.2.10](../0.2.10/README.md) for other decisions.

Generate with `node scripts/build-rust-nextest-inspect.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/rust-nextest-inspect.test.mjs`.
