# Git permissions 0.13.2

Requires Shield `>=0.66.1, <1.0.0`.

Loose and Recommended allow `git diff` with explicit repository selectors
when the working directory and the supplied `--git-dir` and `--work-tree`
paths resolve inside the project, as `git log` and `git ls-tree` already do:

```sh
git --git-dir=meta/acme/.git --work-tree=. diff --no-ext-diff --no-textconv --check
git -C scripts --git-dir=../.git --work-tree=.. diff --stat
```

Strict reviews explicit repository selection. In every profile, a `--git-dir`
that names a Git file asks, because the file can point to another repository.
Outside or protected paths, repeated selectors, `--ext-diff`, `--textconv`,
`--output`, `--no-index`, `--contents` and their abbreviations, and
leading options other than `--no-pager` and `-P` also ask. Before this
release such a request matched no Git rule and the baseline fallback refused it.

Other commands follow [0.13.1](../0.13.1/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.2`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-diff-repository-paths.test.mjs`.
