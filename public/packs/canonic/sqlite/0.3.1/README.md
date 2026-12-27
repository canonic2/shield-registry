# SQLite permissions 0.3.1

Requires Shield `>=0.87.0, <1.0.0`.

## SQL that starts with a comment

SQL that starts with line comments is decided like the same SQL without them:

```sh
sqlite3 -readonly -csv data/app.db '
-- Monthly report
SELECT count(*) FROM orders;'
```

Start the argument with a space or a new line. SQLite reads an argument that
starts with `--` as an option and refuses it, although Shield allows it.

## Report files

| Request | Decision |
| --- | --- |
| `sqlite3 -readonly data/app.db '.read report.sql'` | Allow |
| `sqlite3 -readonly data/app.db < report.sql` | Ask |

Use `.read` for a report in the project. Shield checks the file's path and
trusts it like any other project script.

With `<`, a pipe or a here document, the pack only sees that the SQL comes from
standard input. It can't tell a project file from text that starts a program
with `.shell`, so all of them ask, also with `-readonly`. The prompt now says
this and names `.read`.

Everything else follows [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- sqlite`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-leading-comments.test.mjs`.
