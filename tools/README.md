# Repository tools

Run `node tools/recent-files.mjs` to list the 15 most recently modified files
under `src/packs`, `packs` and `tests`, newest first. Each line shows the age in
seconds and a quoted repository-relative path. Use `--limit 1..100` to change
the count or `--help` for usage. The tool reads metadata only and skips symlinks.

Use this before publication to spot files another session may still be editing.
