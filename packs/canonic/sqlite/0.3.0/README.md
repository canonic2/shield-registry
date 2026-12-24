# SQLite permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

SQL and common dot-commands on databases in the approved write folders run
without asking:

```sh
sqlite3 -header -column data/app.db 'SELECT * FROM users LIMIT 5'
sqlite3 data/app.db .schema
sqlite3 data/app.db '.read schema.sql'
sqldiff data/app.db data/other.db
```

Pass statements as arguments. `sqlite3 data/app.db < schema.sql` and here
documents ask, because Shield cannot read what they run and a script can start
programs. A file named with `.read` runs like any other project script.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `data_changes` | `allow` | SQL that creates, changes or deletes tables or rows, `.import`, `.restore`, `.read`, and copying over a replica with `sqlite3_rsync` |

With `ask`, a statement that only mentions a word such as `delete` also asks.

## Asks with any setting

- a database outside the approved folders, or a protected file;
- a dot-command that writes or reads a file elsewhere, or a hidden file;
- `.shell`, `.system`, `.load`, `.open`, piped output, and any dot-command
  this pack does not name;
- `ATTACH`, `VACUUM INTO`, `load_extension`, `readfile`, `writefile` and
  `edit`;
- `-init` scripts and the interactive prompt;
- copying a database to or from another host.

Regenerate with `npm run build:pack -- sqlite`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-action-settings.test.mjs`.
