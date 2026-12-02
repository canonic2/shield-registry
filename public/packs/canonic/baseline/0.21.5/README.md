# Baseline permissions 0.21.5

All profiles allow `cd` into one named folder inside the project or another
approved writable folder, for example `cd packages/acme` or
`cd /path/to/acme/packages/acme`. `cd` changes only the shell's working
folder, and Shield checks every later command from the folder it selects.
`-L`, `-P` and `-e` need no review. The current folder must be an
approved writable folder too.

A folder outside the approved writable folders asks, because later commands
would run from there. A bare `cd`, which goes to the home folder, `cd -`,
which returns to the previous folder, a folder named with `..`, which `cd`
resolves differently with `-L` and `-P`, and two or more folder operands ask
too. Name the folder by its path instead, such as `cd /path/to/acme`.

This release requires Shield 0.66.0 or later.

Other rules and requirements match [Baseline 0.21.4](../0.21.4/README.md).

Generate with `node scripts/build-baseline-cd.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-cd.test.mjs`.

Licensed under MIT.
