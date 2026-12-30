# Node permissions 0.8.3

Refresh the lockfile for dependencies the project already declares with
`npm install --package-lock-only --ignore-scripts --no-audit --no-fund`.
This follows the same policy as a local install without package names.
Shield still checks the configured package manager and the folder named by
`--prefix`. Adding packages and global installs keep their own checks.

Use `npm ci --offline`, `npm install --prefer-offline` or `yarn install --offline`
for a local install. For options with values, use `--name=value`. A separate
word can name a new dependency. Options that change installation folders,
registries, configuration, script execution or trust checks still need review.

With `package_manager` set, another manager can print its version and
built-in help, such as `pnpm --version`, `pnpm audit --help` and
`yarn npm audit -h`. Scripts and package runners can pass those flags to
other programs, so they still follow the manager restriction.

To run a script without pnpm checking dependencies first, use
`corepack pnpm --dir docs --config.verifyDepsBeforeRun=false build` or
`pnpm --config.verify-deps-before-run=false run test`. The option may
precede or follow `--dir` or `-C`. Other configuration overrides and
values such as `install` still need review.

Other decisions follow [0.8.2](../0.8.2/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-declared-installs.test.mjs`.
