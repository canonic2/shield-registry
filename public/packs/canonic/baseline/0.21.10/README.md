# Baseline permissions 0.21.10

Baseline applies its ordinary script review to `npm --prefix DIRECTORY test`
and `npm -C DIRECTORY run build` when the selected path resolves inside the
project or an approved writable folder. Use one selector before the script
command and put script flags after `--`. Node pack 0.6.7 supplies its ordinary
script decision for the same forms when installed.

See [Baseline 0.21.9](../0.21.9/README.md) for the preceding release.

Generate with `node scripts/build-baseline-npm-directory.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-npm-directory.test.mjs`.
