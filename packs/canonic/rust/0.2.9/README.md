# canonic/rust 0.2.9

Requires Shield `>=0.73.0, <1.0.0`. Shield checks the Nextest command and
literal assignments inside supported `env -u`, `env -i` and `env --`
launchers. The existing command and path requirements still apply.

All profiles allow the exact compiler identity query `rustc --version --verbose`
in either flag order, including existing configured executables and
`rustup run TOOLCHAIN rustc`. The short identity queries and bounded
`--print` requests remain available. Compilation uses the existing source
and output path checks.

`cargo xtask --help` and `cargo xtask install` ask in all profiles, even
from a writable package directory. Cargo resolves aliases from project,
ancestor and user configuration and can also resolve an external subcommand.
Shield cannot verify that `xtask` expands to `run --package xtask --`.
See the [Cargo configuration reference](https://doc.rust-lang.org/cargo/reference/config.html#alias).

See [0.2.8](../0.2.8/README.md) for other commands and settings.

Generate with `node scripts/build-rust-version-metadata.mjs` and validate with
`npm test -- --shield /absolute/path/to/shield scripts/rust-version-metadata.test.mjs`.
