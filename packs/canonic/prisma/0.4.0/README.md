# canonic/prisma 0.4.0

Requires Shield `>=0.87.0, <1.0.0`. Local work no longer asks, and one
setting decides about changing a database. The refusals are those of
[0.3.0](../0.3.0/README.md).

## Allowed by default

`prisma generate`, `validate`, `format`, `init`, `migrate status`,
`db pull`, `migrate diff` between schema files, help and version, with files in
the approved folders. `generate` runs the generators that the schema names, and
Prisma runs the project's `prisma.config.ts`. `db pull` rewrites the schema file.

This covers `prisma` and `prisma7` directly and through `npx`, `npm exec`,
`pnpm`, `pnpm exec`, `yarn`, `yarn exec`, `bunx` and `bun x`.

## Setting

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | `migrate dev`, `migrate deploy`, `db push` and `db seed` |

These change the database that the project's configuration or `DATABASE_URL`
selects, which can be local or production. The command does not show which, so
`allow` covers both. A migration can drop tables, and Shield does not read
migrations.

## Asks with any setting

- `db execute`, which runs any SQL, and `migrate resolve`;
- `--url` and other options that name a database;
- `studio`, `dev` and other commands that keep running;
- Prisma's hosted services, such as `project`, `postgres` and `deploy`;
- a named version, such as `npx prisma@7`, and `pnpm dlx` or `yarn dlx`,
  because they can download another release;
- `npm exec prisma` and `pnpm exec prisma` with the Node pack installed, which
  reviews `exec` forms it does not name. Use `npx prisma` or `pnpm prisma`;
- files outside the approved folders, protected files, and unknown commands or
  options.

`migrate reset`, `--force-reset`, `--accept-data-loss` and deleting hosted
resources stay refused.

Regenerate with `npm run build:pack -- prisma`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-action-settings.test.mjs`.
