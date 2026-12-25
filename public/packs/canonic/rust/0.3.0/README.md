# Rust permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

Two settings decide whether common Cargo actions ask. Each is `allow` by
default; choose `ask` to review every request, as 0.2.15 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `tool_installs` | `cargo install` from the default registry or a project folder | `--git`, `--index`, `--registry`, `--config`, and `cargo uninstall` |
| `package_publishing` | `cargo publish` | `--registry`, `--index`, `--token`, a crate outside the approved folders, `cargo yank` |

They also cover `cargo +TOOLCHAIN` and `rustup run TOOLCHAIN cargo`, and have
the same names in the Go, Node and Python packs. Installing a crate runs its
build script. A published version can be yanked but not replaced.

`cargo clean` no longer asks, since its target folder must already be inside
the approved write folders. Outside them it is refused, as before.

## Allowed by default

Project aliases, Cargo plugins and options this pack does not name run without
asking. 0.2.15 asked for all of them:

```sh
cargo xtask check-notices
cargo machete
cargo build --timings
```

They run project code, as `cargo run` and `cargo test` do. These still ask:

- a working folder, file or path option outside the approved folders, or a
  protected file such as `.env`. Arguments of the program that `cargo run`
  or `cargo test` starts are not checked;
- `cargo yank`, `owner`, `login`, `logout`, `config` and `uninstall`;
- `--git` with `add` or `install`, and other registries;
- `--config` and `-Z`;
- `cargo nextest self`, `--debugger`, `--tracer`, `--user-config-file` and
  `--tool-config-file`;
- `cargo watch -s` or `--`, which run any command;
- `cargo release --execute` and `cargo workspaces publish`, which publish
  crates, tag and push.

Everything else carries forward from [0.2.15](../0.2.15/README.md).

Regenerate with `npm run build:pack -- rust`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-action-settings.test.mjs`.
