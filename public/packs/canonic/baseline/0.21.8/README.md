# Baseline permissions 0.21.8

The exact command `claude --version` is allowed in every profile.

Unsupported jq forms report jq-specific guidance in all profiles. Upstream jq
writes to stdout. To save results, use shell redirection with an approved
output path, for example `jq -c 'del(.a)' full.json > baseline.json`.
Strict asks before writing the output.

When Shield cannot check the reference file for find's `-newer`, `-anewer`,
`-cnewer` or file-based `-newerXY`, Baseline denies the invocation. The
refusal names these primaries and suggests `-mtime` for age-based filtering.

See [Baseline 0.21.7](../0.21.7/README.md) for the preceding release.

Generate with `node scripts/build-baseline-jq-guidance.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-jq-guidance.test.mjs`.

Licensed under MIT.
