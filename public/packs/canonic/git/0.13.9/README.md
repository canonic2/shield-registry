# Git permissions 0.13.9

`--git-dir` can name a linked worktree's Git file, as in a Gate checkout,
where `.gate/repos/public` links to a worktree:

```sh
git --git-dir=.gate/repos/public/.git log -3 --format='%H %an%n%B---'
git --git-dir=/abs/path/to/checkout/.gate/repos/public/.git --work-tree=. diff --stat
```

`log`, `ls-tree`, `diff` and the Gate `stash apply` form decide these
like a Git folder in the project. Shield follows the Git file to its
administrative folder, which must link back to it, and checks every repository
folder Git reads: each must be inside the project, or in the main checkout Hub
confirms the workspace belongs to, outside `.shield` and the other protected
folders. A Git file that points anywhere else keeps its review, as before.

A `--git-dir` that does not exist leaves nothing to verify, so these rules
now ask for it. Retained fixtures that name `.gate/repos/public/.git` run
where it is missing, and change from Allow to Ask in Loose and Recommended.

A no-index comparison can now name two folders as well as two files:

```sh
git diff --no-index --stat --no-ext-diff --no-textconv old/ new/
git diff --no-index --check --no-ext-diff --no-textconv old/ new/
```

Git only reads them, so Loose and Recommended allow it when everything under
both folders is in approved folders and outside protected paths such as
`.git`, `.env` and `.ssh`. Without `--no-ext-diff --no-textconv`, or
with a folder outside the approved roots, it still asks; Strict asks for every
no-index comparison.

Needs Shield 0.83.0 or later. Other decisions follow [0.13.8](../0.13.8/README.md).

Generate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-file-selectors.test.mjs`.
