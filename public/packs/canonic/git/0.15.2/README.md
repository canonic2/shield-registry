# Git permissions 0.15.2

`git diff --no-index` with summary-only flags (`--stat`, `--numstat` or
`--name-only`) on two approved files or folders no longer requires
`--no-ext-diff --no-textconv`, because Git does not run external diff drivers
or textconv helpers for summary-only output:

```sh
git diff --no-index --stat docs schemas
git diff --no-index --numstat package.json release.json
git diff --no-index --name-only docs schemas
```

Full patches without `--no-ext-diff --no-textconv`, summary flags combined with
patch options such as `-p` or `--patch-with-stat`, explicit `--ext-diff` /
`--textconv` / `--output`, and paths outside approved read folders or inside
protected settings still ask.

Everything else follows [0.15.1](../0.15.1/README.md).

Regenerate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-no-index-summaries.test.mjs`.
