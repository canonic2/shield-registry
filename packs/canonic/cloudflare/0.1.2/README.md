# Cloudflare permissions 0.1.2

Requires Shield `>=0.53.0, <1.0.0`.

This version covers Cloudflare's `cf` CLI. The npm package `cf` installs the
same program under two names, `cf` and `cloudflare`.

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `cf --version`, `cf --help` and `cf PRODUCT COMMAND --help` | Allow | Allow | Allow |
| `cf cli search "TASK"`, a local search of the command list | Allow | Allow | Allow |
| Commands that delete, purge, remove, revoke, terminate or restore, such as `cf dns records delete` | Ask | Deny | Deny |
| Every other command, including reads, `cf dev`, `cf deploy` and secrets | Ask | Ask | Deny |

Reads ask because they return account data. The same decisions apply through
`npx cf`, `npm exec cf`, `pnpm cf`, `yarn cf`, `bunx cf` and their `exec` and
`dlx` forms, with or without a version, except that help and version ask there:
a package runner can download and run the package first.

`--force`, `--dry-run` and `--local` don't relax a decision.

## If `cf` is the Cloud Foundry CLI

Cloud Foundry's CLI is also named `cf`, and Shield can't tell which one is
installed. With this pack, Cloud Foundry commands get the decisions in the table:
`cf push` and `cf apps` ask, and `cf delete` and `cf delete-space` ask in Loose
and are denied in Recommended. If you use both tools, run Cloudflare's as
`cloudflare` and add a project rule for the `cf` commands you want to allow.
Shield suggests this pack when it finds `wrangler`, `cloudflared` or
`cloudflare`, and not for `cf` alone.

Wrangler and cloudflared decisions follow [0.1.1](../0.1.1/README.md).

Generate with `npm run build:pack -- cloudflare`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare-cf.test.mjs`.
