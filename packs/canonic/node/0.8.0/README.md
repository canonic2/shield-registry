# Node permissions 0.8.0

Requires Shield `>=0.87.0, <1.0.0`.

Adds five settings to [0.7.1](../0.7.1/README.md). Its other rules are unchanged.

## Settings

Each is `allow` by default; choose `ask` to review every request.

| Setting | Covers |
| --- | --- |
| `package_additions` | `npm install PACKAGE`, `pnpm add`, `yarn add`, and updates |
| `tool_installs` | `npm install -g`, `pnpm add -g`, `playwright install` |
| `package_execution` | `npx`, `npm exec`, `pnpm dlx` and `exec`, `yarn dlx`, and `create` or `init PACKAGE` |
| `package_publishing` | `npm publish`, `pnpm publish`, `yarn publish` and `yarn npm publish` |
| `browser_runs` | Playwright tests, browser windows, traces and reports |

They cover the same commands through Corepack. The Go, PHP, Python and Rust
packs use the same names.

`package_execution` leaves out Prisma, Wrangler, the AWS CDK and Supabase, which
change databases and deployments. Their own packs decide about them, and
`npx prisma` and the like ask when no installed pack does.

## Asks with any setting

- packages from a URL, Git, a local file or another `--registry`;
- `npx -c`, `pnpm exec --shell-mode`, and shells or `curl` through a package
  manager;
- `unpublish`, `dist-tag`, `deprecate`, `owner` and `access`, and a one-time code
  on the command line;
- a file outside the approved folders, or a protected one such as `.env`;
- `playwright install --with-deps`, which installs system packages.

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-action-settings.test.mjs`.
