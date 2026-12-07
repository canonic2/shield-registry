# Git permissions 0.13.5

Requires Shield `>=0.66.1, <1.0.0`.

Loose and Recommended export the Codex prefix `git merge-tree`, so Codex runs
an allowed merge preview such as

```sh
git merge-tree --write-tree --name-only HEAD origin/main
```

without asking for approval itself. Since Git 2.38 the command writes the
merged tree to the object store by default, which Codex's sandbox keeps
read-only. Shield's decisions don't change: `git merge-tree` never changes
refs, the index or the work tree, so it is allowed outside Strict.

The prefix covers every `git merge-tree` command Shield allows. No
`merge-tree` option runs a program, but merge drivers configured for the
repository can, as for any merge, and they now run outside the Codex sandbox.
Strict asks and exports no prefix. Leading options such as `git --no-pager`
or `git -C DIR` aren't covered by the prefix.

Other commands follow [0.13.4](../0.13.4/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.5`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-merge-tree-prefix.test.mjs`.
