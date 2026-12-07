# Node permissions 0.6.9

Loose and Recommended allow Turborepo task previews run through Yarn or pnpm
from inside the project. Strict asks, as it does for `turbo --version`, because
the package manager loads project configuration first.

- `yarn turbo run TASK... --graph` prints the task graph as DOT on stdout.
  `--graph=FILE` writes a file and keeps review.
- `yarn turbo run TASK... --dry`, `--dry=text` or `--dry=json` describes the
  tasks without running them. It also needs a `--cache` value that gives the
  Remote Cache no access, such as `--cache=local:r,remote:`. The Turborepo
  docs don't say whether a dry run checks the Remote Cache.

Task names come right after `run`, up to 6 of them, followed only by
the preview flag, `--filter`/`-F` and `--cache`. Git filters such as
`[HEAD^1]`, `--affected`, other flags and words after the flags keep review,
and so does a set `NODE_OPTIONS`, `TURBO_BINARY_PATH`, `TURBO_DOWNLOAD_LOCAL_ENABLED`, `TURBO_LOG_FILE`, `TURBO_RUN_SUMMARY`, `TURBO_EXPERIMENTAL_TRACE`.
Turborepo's own telemetry and update notice behave as they do for the
`turbo --version` allowance.

Other decisions follow [0.6.8](../0.6.8/README.md).

Generate with `node scripts/build-node-turbo-preview.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-turbo-preview.test.mjs`.
