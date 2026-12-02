# Git permissions 0.13.0

Requires Shield `>=0.66.1, <1.0.0`.

An agent cannot work without version control, so Loose and Recommended allow
the everyday Git work that changes history or a remote:

- `git commit --amend`, which replaces the last commit; the reflog keeps the
  original.
- `git push`, including to `main`. A plain push only fast-forwards the
  remote branch.
- `git push --force-with-lease` when every operand names the remote or a
  branch other than `main` or `master`, as in
  `git push --force-with-lease origin feature-x` or
  `git push --force-with-lease origin HEAD:feature-x`. `--force-if-includes`
  and `-u` may accompany it.

Strict asks for all three. The Gate pack decides the same operations the same
way.

A leased push asks in Loose and Recommended, and Strict refuses it, when it
rewrites `main` or `master` (also as `heads/main`, `refs/heads/main` or a
`SOURCE:main` refspec), names no branch (`HEAD`, `@`, or only the remote),
uses `--all`, `--branches`, `--mirror` or `--tags`, or has an option the
check does not know, including an abbreviated `--force-…`. `--force`, `-f`,
`+refspec`, `--delete`, `:branch`, `--mirror` and `--prune` keep their own
review, as do `--receive-pack`, `--upload-pack` and `--exec`, each also in the
abbreviations Git accepts, such as `--del` or `--rece`. `commit --no-verify`
and `-n` still ask.

The check reads the command, not Git's configuration: a remote whose
`remote.<name>.push` setting maps a branch onto `main` is not visible to it.
Changing that setting is itself reviewed only where Git's configuration rules
review it.

Other commands follow [0.12.5](../0.12.5/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.0`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-version-control.test.mjs`.
