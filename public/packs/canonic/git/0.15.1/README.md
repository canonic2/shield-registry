# Git permissions 0.15.1

Requires Shield `>=0.87.0, <1.0.0`.

`git --git-dir=REPOSITORY` with `archive`, `log`, `ls-tree` or `diff` no
longer asks in another approved folder, such as a sibling worktree of the
project:

```sh
cd ../acme-feature && git --git-dir=.gate/repos/app/.git archive -o /tmp/acme/source.tar HEAD packages/app
cd ../acme-feature && git --git-dir=.gate/repos/app/.git log --oneline
```

0.15.0 allowed these only in the project, and `git -C REPOSITORY` in both. For
a linked worktree, Shield also checks the repository its Git file names.

These still ask:

- a repository, work tree or working folder outside the approved ones, or in
  protected settings such as `.shield` or `.ssh`;
- an archive written outside the approved folders, in `.git` or in Shield's own
  files;
- `archive` with `--remote`, `--exec` or `--add-file`, and `log` or `diff`
  with an external program or an output file.

Other commands with `--git-dir`, such as `status`, still ask in a linked
worktree outside the project. Use `git -C FOLDER status` there.

## Comparing two files

`git diff --no-index` prints the whole patch of two approved files without
asking, also when one is in a sibling worktree:

```sh
git diff --no-index --no-ext-diff --no-textconv -- src/app.ts ../acme-feature/src/app.ts
```

`--no-ext-diff` and `--no-textconv` are required, because without them Git can
run a configured program. Options that only shape the patch, such as `-U5`,
`-w`, `--word-diff` and `--name-only`, can be added. These still ask:

- folders, except with `--stat` or `--check`;
- a file outside the approved folders, or a protected one such as `.env`;
- `--output`, `--ext-diff`, `--textconv` and any option not listed here or in
  the pack.

Everything else follows [0.15.0](../0.15.0/README.md).

Regenerate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-approved-repositories.test.mjs`.
