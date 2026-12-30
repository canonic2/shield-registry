# SQLite permissions 0.3.2

## Choosing a backup destination

`-readonly` applies to the source database. The backup still writes a file.
Shield checks the database argument separately. It cannot resolve an absolute
filename embedded in a `.backup` string, so that form needs review even when
the destination looks like a project path.

From the project root, use a simple relative path in a directory you know is
writable and approved. Check the destination for symlinks first. The pack
checks the spelling of the relative filename, not where a link points.

```sh
sqlite3 -readonly data/one.db ".backup 'target/qa/copy/one.db'"
```

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- sqlite`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-backup-guidance.test.mjs`.
