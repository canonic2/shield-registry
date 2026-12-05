# Baseline permissions 0.21.9

`uuidgen` is allowed in every profile when it only prints UUIDs: no
arguments, macOS `-hdr`, and util-linux's kind, format, help and version
options, including `--namespace`/`--name` for hash-based UUIDs and
`--count` from 1 to 9999. Operands and other options remain unclassified and
are denied.

See [Baseline 0.21.8](../0.21.8/README.md) for the preceding release.

Generate with `node scripts/build-baseline-uuidgen.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-uuidgen.test.mjs`.

Licensed under MIT.
