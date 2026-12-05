# Node permissions 0.6.7

Loose and Recommended allow `npm --prefix DIRECTORY test` and
`npm -C DIRECTORY run build` for a directory inside the project or an
approved writable root. Strict asks. Use one selector before the script
command and put script flags after `--`.

Other decisions follow [Node 0.6.6](../0.6.6/README.md).

Generate with `node scripts/build-baseline-npm-directory.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-npm-directory.test.mjs`.
