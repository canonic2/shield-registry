# Rust permissions 0.2.13

`cargo search` and `cargo info` keep their decision when they name crates.io
with `--registry crates-io`: Loose and Recommended allow them, and Strict asks.

```sh
cargo search acme-widgets --limit 1 --registry crates-io
cargo info acme-widgets@1.2.3 --registry crates-io
```

Any other registry name still asks, because a private registry can require a
token even for these reads. `--registry` on other commands, such as `cargo publish`, `cargo owner` and
`cargo install`, still asks in every profile. So do `--token`,
`--credential-provider` and `--index`, which takes a URL, on any command. Put
Cargo's own options after `search` or `info` when using `--registry`.

Other decisions follow [0.2.12](../0.2.12/README.md).

Generate with `npm run build:pack -- rust`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-registry-reads.test.mjs`.
