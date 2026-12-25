# Bun permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

`bun` and `bunx` run without asking, unless a rule below asks. 0.2.0 asked for
everything but help and version output:

```sh
bun test
bun run lint
bun scripts/build.ts
bun install --frozen-lockfile
bun build ./src/index.ts --outdir ./dist
```

These run project code: scripts, tests, macros and plugins. From a shell, a
script file must exist in an approved write folder. `bun NAME` covers common
script names such as `dev` and `lint`; use `bun run NAME` for others.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `package_additions` | `bun add`, `bun install PACKAGE`, `bun update` |
| `tool_installs` | `bun add -g` and other global installs |
| `package_execution` | `bunx`, `bun x`, `bun create` |
| `package_publishing` | `bun publish`, except with `--dry-run` |

The Go, Node, PHP, Python and Rust packs use the same names. With `ask`,
`package_additions` also reviews `bun install -g`.

## Asks with any setting

- inline code (`-e`, `-p`), standard input, `bun repl` and `bun exec`;
- packages and scripts from a URL or Git, another `--registry`, and shells or
  `curl` through `bunx`;
- `bun pm trust`, `bun upgrade`, and a one-time code on the command line;
- a file outside the approved folders, or a protected one such as `.env`;
- a debugger open to the network, and an inline `BUN_OPTIONS` assignment;
- Prisma, Wrangler, the AWS CDK and Supabase, unless their own pack decides.

Regenerate with `npm run build:pack -- bun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/bun/bun-action-settings.test.mjs`.
