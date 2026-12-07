# Baseline permissions 0.21.13

`bash -n`, `sh -n` and `zsh -n` check one script for syntax errors and are
allowed in every profile when the script is an approved file inside the read
roots, outside credential folders such as `.ssh` and `.aws`. With `-n`,
the shell parses the script without running it or any startup file
(`BASH_ENV`, `ENV`, `ZDOTDIR`, login profiles). Bash may also take
`-o posix` and `-O extglob`, which change what parses.

Other forms keep their previous decision: running a script, `-c`, `-i`,
`+n`, reading the script from stdin, more than one operand, and other
options.

See [Baseline 0.21.12](../0.21.12/README.md) for the preceding release.

Generate with `node scripts/build-baseline-shell-syntax-check.mjs`. Validate
with `npm test -- --shield /absolute/path/to/shield scripts/baseline-shell-syntax-check.test.mjs`.

Licensed under MIT.
