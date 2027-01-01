# Git permissions 0.15.3

Requires Shield `>=0.98.0, <1.0.0`.

## Verified local `git fast-export | git fast-import` pipelines

A direct local pipeline from an allowed `git fast-export` into a bounded
`git fast-import` targeting an existing approved writable repository outside
the project's own `.git` folder now follows the `fast_import_pipelines`
setting (`allow` by default; choose `ask` to review):

```sh
git fast-export --signed-commits=verbatim --use-done-feature --branches --tags \
  | git -C target/converted.git fast-import --done --quiet
```

Shield verifies the producer, the consumer options and the destination
repository together through `git-fast-import-pipeline-v1`.

Standalone `git fast-import`, arbitrary input streams, `--force`,
`--allow-unsafe-features`, `--bare`, mark files (`--export-marks`,
`--import-marks*`), `-c` / `GIT_*` overrides, importing into the project's own
`.git` folder, and destinations outside approved write folders continue to ask
with either value.

Everything else follows [0.15.2](../0.15.2/README.md).

Regenerate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-fast-import-pipeline.test.mjs`.
