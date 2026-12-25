# canonic/postgresql 0.3.0

Requires Shield `>=0.87.0, <1.0.0`. Two settings decide about reading and
changing a database. The refusals are those of [0.2.0](../0.2.0/README.md).

`pg_isready`, reading an archive with `pg_restore --list`, help and version
run without asking.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `data_reads` | `allow` | `psql -c` with `SELECT`, `WITH`, `TABLE`, `VALUES`, `SHOW`, `EXPLAIN` or a describe command such as `\dt`; `psql --list`; `pg_dump` to standard output or an approved folder |
| `resource_changes` | `ask` | `psql -c` with other SQL, `psql -f` with a file in an approved folder, `pg_restore` into a database, `createdb`, `vacuumdb` and `reindexdb` |

The command does not always show whether a database is local or production, so
the settings cover both. Shield does not read the files that `psql -f` and
`pg_restore` run: they can drop tables, and a psql script can start programs.
A `SELECT` can call a function of the database that changes data, which the
command does not show either. Use a read-only role where that matters.

With `resource_changes: ask`, a query that only mentions a word such as
`delete` also asks.

## Asks with any setting

- `DROP`, `TRUNCATE`, `GRANT`, `REVOKE`, `COPY`, and SQL that manages roles,
  databases, extensions or the server;
- functions that open files or other connections, or stop other sessions;
- `\!`, `\copy`, and backslash commands other than describe commands;
- interactive `psql`, and SQL on standard input;
- a connection with a password, a service or a connection file;
- `pg_dumpall`, `pg_basebackup`, `createuser`, `clusterdb`, `pg_amcheck` and
  `pgbench`, `vacuumdb --full` and `reindexdb --system`;
- files outside the approved folders, protected files, and options this pack
  does not name.

`dropdb`, `dropuser` and `pg_restore --clean` stay refused.

Regenerate with `npm run build:pack -- postgresql`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/postgresql/postgresql-action-settings.test.mjs`.
