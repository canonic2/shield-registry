# Node permissions 0.8.4

Requires Shield `>=0.98.0, <1.0.0`.

## Inline Node code (`inline_code`)

Adds the `inline_code` setting (`allow` by default; choose `ask` to review),
shared with the Python and PHP packs:

- With `allow`, directly supplied literal inline Node code (`node -e`, `-p`,
  `--eval`, `--print`, with optional `--no-warnings`, `--no-deprecation`,
  `--input-type=module|commonjs`, `--experimental-strip-types`,
  `--no-experimental-strip-types`) runs from an approved write folder with
  `trust_inline_code: true`.
- With either value, preload and loader options (`-r`, `--require`, `--import`,
  `--loader`, `--experimental-loader`), `NODE_OPTIONS` and `NODE_PATH`,
  unlisted flags, opaque shell substitutions (`node -e "$(...)"`), piped code
  (`curl ... | node`), and running outside approved write folders continue to
  ask or be refused.

## Verified session temporary `--config` files

`code-paths` (and `code-paths-separator-1..7`) now accept `--config PATH` and
`--config=PATH` inside a temporary folder Shield verifies belongs to the
requesting session (`accept: "verified_session_temp"`, `session-temp-root-v1`),
such as `yarn test --config <session-scratch>/review.config.ts`.

Shared temporary directories (`/tmp`), external `access_paths.write` roots,
symlinks resolving outside the verified scope, protected folders and unapproved
external paths continue to ask.

## Script arguments containing `g` and `pnpm run` options

Global-flag token scans across npm, pnpm, Yarn and Corepack now match short-flag
clusters containing `g` (`^-[A-Za-z]*g[A-Za-z]*$`) instead of substring-matching
every single-dash argument, so script arguments such as
`-only-testing:Suite/Case` no longer ask as a global configuration option.

For `pnpm`, `pn`, `yarn` and `yarnpkg` (directly and through `corepack`),
arguments passed after `run <script>` or `run-script <script>` are forwarded to
the script rather than scanned as package-manager or Corepack global flags.
Global flags before the subcommand (`pnpm -g run build`,
`corepack -g pnpm run build`) or before the script name (`pnpm run -g build`,
`pnpm run --global build`), `corepack enable`/`prepare`, npm trailing `-g`,
and credential-bearing `config get` / `get` reads continue to ask or be refused.

## Filtered `pnpm install` (`--filter` / `-F`)

`pnpm install` / `pnpm i` (directly, with `--dir`/`-r`, and through `corepack`)
now accepts `--filter SELECTOR` and `-F SELECTOR` after the subcommand as well as
before it, including repeated filters and install-only flags such as
`--frozen-lockfile`, `--no-frozen-lockfile`, `--offline`, `--ignore-scripts`,
`--lockfile-only`, `--fix-lockfile`, `--no-optional`, and `--dev`. Package
additions with trailing `--filter` follow `package_additions`; flag-like filter
values, `-g`, and registry or directory overrides continue to ask.

## `pnpm --pm-on-fail=ignore|warn|error`

Allowed pnpm commands (scripts, shorthand scripts, workspace `--filter`/`-r`
scripts, `install`, inspection, and `audit`, directly and through `corepack`)
now accept `--pm-on-fail=ignore`, `--pm-on-fail=warn`, and `--pm-on-fail=error`
(and the separate-argument form `--pm-on-fail VALUE`) before the command.
`--pm-on-fail=download`, global or registry overrides, and credential-bearing
config reads continue to ask or be refused.

Duplicate literal selectors and manager executable lists were compacted to keep
the pack comfortably below Shield's 1 MiB artifact limit.

Other decisions follow [0.8.3](../0.8.3/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-inline-and-session-config.test.mjs`.
