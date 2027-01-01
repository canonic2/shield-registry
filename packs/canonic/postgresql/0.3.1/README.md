# canonic/postgresql 0.3.1

## Read-only transactions in `psql -c`

Under `data_reads` (`allow` by default), `psql -c` and `--command` now accept
read-only queries wrapped in an explicit `BEGIN [TRANSACTION|WORK] READ ONLY;`
or `START TRANSACTION READ ONLY;` block (with an optional trailing `COMMIT`,
`END`, or `ROLLBACK`):

```sh
psql -X -q -A -t -v ON_ERROR_STOP=1 -h /tmp -U app -d postgres -c "BEGIN READ ONLY; SELECT 1; COMMIT;"
```

`BEGIN;` without `READ ONLY`, `BEGIN READ WRITE;`, `SET`/`RESET` statements
(such as `SET TRANSACTION READ WRITE` and `SET default_transaction_read_only = off`),
nested `BEGIN` statements, DML/DDL, `psql-serious-sql` functions, and embedded
`psql` meta-commands (`\!`, `\copy`, `\o`, `\i`, etc.) continue to ask.

## Approved Unix socket directories in `-h` / `--host`

`psql`, `pg_isready`, `pg_dump`, `pg_restore`, `createdb`, `vacuumdb`, and
`reindexdb` now accept Unix domain socket directory paths in `-h` / `--host`
(starting with `/`, `.`, or `..`, including paths with spaces such as macOS
`Application Support`) when the path resolves inside the project or an approved
`access_paths.read` / `access_paths.write` root:

```sh
psql -X -q -A -t -h "/path/to/Application Support/App/postgres" -U app -d postgres -c "SELECT 1;"
```

`/tmp`, `/var/run/postgresql`, and standard hostnames/IPs continue to work as
before. Socket paths outside approved roots, traversal outside approved roots,
protected locations (`.ssh`, `.aws`, `.git`, `.shield`, `.env`, etc.), and
comma-separated multi-host socket strings continue to ask.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- postgresql`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/postgresql/postgresql-read-only-transactions.test.mjs`.
