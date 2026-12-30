# SSH permissions 0.3.1

Preview or copy selected files between two local folders with a local list:

```sh
rsync -anc --itemize-changes --files-from=files.txt source/ destination/
rsync -ac --files-from files.txt source/ destination/
```

Shield checks the list file and both trees. The list names files relative to
the source. Use folders below the project root to avoid including protected
files. Local dry runs (`-n` or `--dry-run`) need only read access. An actual
copy needs write access to the destination.

Remote lists and transfers with a list, shell helpers, deletion and options
that follow links still ask. Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- ssh`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-local-lists.test.mjs`.
