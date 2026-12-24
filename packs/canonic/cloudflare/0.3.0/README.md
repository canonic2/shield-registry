# canonic/cloudflare 0.3.0

Requires Shield `>=0.87.0, <1.0.0`. Decisions are the same through `npx`,
`npm exec`, `pnpm`, `yarn`, `bunx` and `bun x`.

## Allowed by default

- Local work in the approved write folders: `wrangler dev`, `pages dev`,
  `types`, `deploy --dry-run`, D1, KV and R2 commands with `--local`,
  `cf dev` and `cf build`.
- Account metadata, such as `wrangler deployments list`, `whoami` and
  `secret list`, which prints names only.
- `cloudflared tunnel list` and `info`, and checking ingress rules.

## Settings

The AWS pack has the same settings, so one answer covers both.

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | Deploying and rolling back Workers and Pages; creating and writing to KV, R2, D1, Queues, Vectorize and similar; `cf deploy` and `cf` commands that create or update |
| `data_reads` | `allow` | KV values, R2 objects, D1 exports, Vectorize queries, workflow instances, and `cf` commands that list or get |

With `resource_changes: allow`, D1 migrations and SQL files can delete data.
Shield does not read them. It does ask about `d1 execute --command` when the SQL
says drop, delete or truncate.

## Asks with any setting

- Secrets, tokens, signing in, certificates and Hyperdrive connections;
- public access: tunnels, `r2 bucket dev-url`, domains, `dev --remote`,
  `dev --tunnel` and a development server that listens on the network;
- `wrangler tail`, which does not end on its own;
- `bun x` in a shell command, because Shield reviews what `bun` runs. Use
  `bunx` instead;
- `npm exec wrangler` with the Node pack installed, which reviews `npm` forms it
  does not name. Use `npx` instead;
- files outside the approved folders, protected files, another package
  registry, and commands this pack does not name.

Commands that delete, purge or restore resources stay refused.

If you also use Cloud Foundry, whose CLI is named `cf` too, see
[0.1.2](../0.1.2/README.md).

Regenerate with `npm run build:pack -- cloudflare`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare/cloudflare-action-settings.test.mjs`.
