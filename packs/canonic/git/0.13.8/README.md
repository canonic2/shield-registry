# Git permissions 0.13.8

Loose and Recommended allow operations whose only risk is losing local work
when Git runs in an approved writable folder:

```sh
git reset --hard HEAD~1
git restore src/app.js
git checkout -- src/app.js
git clean -fd
git rm -f src/old.js
git branch -D old-feature
git stash drop
git worktree remove --force ../acme-feature   # when that folder is writable
```

Forced `switch` and `checkout`, `mv -f`, tag deletion, `stash clear`
and `worktree prune` decide the same way. From a folder outside the writable
roots, or for a worktree outside them, these keep their earlier review.
Strict keeps its decisions.

`git clean -x` and `-X`, which also delete ignored files such as `.env`,
keep their review, as do reflog, ref, note and replace-ref deletion, submodule
changes, forced pushes and fetches, and commands that run other programs.
`-C`, `--git-dir` and `--work-tree` forms keep their repository-path checks:
they decide the same way only when those folders are approved, and keep their
review for another repository such as `git -C /other/repo reset --hard`.

A whole-tree operation such as `reset --hard` or `clean -fd` acts on the
repository that contains the working folder. When that repository's root lies
above the approved writable folder, the operation reaches files outside it.

Other decisions follow [0.13.7](../0.13.7/README.md).

Generate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-local-changes.test.mjs`.
