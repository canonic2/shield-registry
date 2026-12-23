# canonic/prisma 0.3.0

Checking, comparing and generating from schema files no longer asks when the
files are in approved folders. The project and the agent's temporary folders,
including its session scratchpad, are approved.

| Request | 0.2.0 | 0.3.0 |
| --- | --- | --- |
| `prisma validate`, with or without `--schema` | Ask | Allow |
| `prisma migrate diff` between schema files or `--from-empty`/`--to-empty`, with `--script`, `--exit-code` or `--output` | Ask | Allow |
| `prisma generate --schema PATH`, with `PATH` in an approved write folder | Ask | Allow |
| The same with a schema or output outside approved folders, a schema in a credential folder, or an output in `.git` or `.shield` | Ask | Ask |
| `migrate diff` with a database URL, a migrations folder or a shadow database | Ask | Ask |
| `prisma generate` without `--schema`, and `--config` with any command | Ask | Ask |
| `migrate deploy`, `db push` and every other command | Ask | Ask |
| `migrate reset`, `db push --force-reset` and `--accept-data-loss` | Deny | Deny |

This covers `prisma` and `prisma7` run directly or through `npx`, `npm exec`,
`pnpm`, `pnpm exec`, `yarn`, `yarn exec`, `bunx` and `bun x`. A named version,
such as `npx prisma@7`, and `pnpm dlx` or `yarn dlx` still ask, because they
can download another release. `npx prisma` downloads Prisma when the folder has
no installed copy.

Two things Shield can't see from the command:

- Prisma loads `prisma.config.ts` from the current folder, which runs its code.
- `prisma generate` runs the generators the schema names and writes where the
  schema says. The rule checks where the schema is, not that output path.

Everything else follows [0.2.0](../0.2.0/README.md).

Regenerate with `npm run build:pack -- prisma`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-schema-checks.test.mjs`.
