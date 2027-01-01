# SQLite permissions 0.3.3

## Choosing a `.read` SQL file path

Like `.backup`, Shield checks the database argument separately and cannot
resolve an absolute, hidden, or parent-traversing filename embedded inside a
`.read` dot-command string. That form continues to ask, now explaining the
embedded `.read` path restriction instead of blaming standard input.

Use a simple relative path from the working folder (or `cd` into the approved
folder holding the SQL file first):

```sh
sqlite3 data/one.db '.read schema.sql'
cd /path/to/session-scratch && sqlite3 x.db '.read schema.sql'
```

Other decisions follow [0.3.2](../0.3.2/README.md).

Regenerate with `npm run build:pack -- sqlite`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-read-guidance.test.mjs`.
