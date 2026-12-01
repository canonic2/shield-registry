# Git permissions 0.12.5

Requires Shield `>=0.66.1, <1.0.0`.

A leading `--git-dir=DIR` takes the decision of the same command without it,
in the same working folder, when `DIR` is an existing folder inside the
working folder whose repository data stays inside that folder. For example,
`git --git-dir=meta/acme/.git --work-tree=. archive -o acme.tar HEAD`
is decided as `git archive -o acme.tar HEAD`. `--work-tree` is
dropped only when it names the working folder itself, because Git resolves
paths from the work tree. Any other selector, such as a Git file pointing
elsewhere, a link or `commondir` leading out of the folder, a missing folder,
Shield state, a repeated selector or a selector before `-C`, keeps the
command as written. After a leading `-C DIR`, the selectors stay as written
and resolve from `DIR`. Explicit `git log` and `git ls-tree` repository-path rules from
0.12.2 and 0.12.3 keep their decisions.

Loose and Recommended allow `git archive -o FILE` and `--output=FILE` when
`FILE` is in an approved writable location outside `.git`, `.gate` and
Shield state. Native Claude Code and Codex hooks include the system temporary
folders, so `git archive --format=tar.gz -o /tmp/acme.tar.gz HEAD` is allowed
there. Strict asks. A destination outside those locations, `--add-file`,
`--remote`, `--exec` or a form the path check cannot parse asks in every
profile. Archives written to standard output keep their earlier decision.
`git -C DIR archive -o FILE` resolves a relative `FILE` from `DIR`.

The earlier `scoped-output-archive` fixture asked for an archive written into
the project. It is now routine output, like `git log --output`. Earlier
repository-path fixtures that select the working folder's own repository, such
as `git --git-dir=.git log --output=review.log`, `git --work-tree=. status`
and `git --git-dir=.git --work-tree=. reset --hard`, now take the plain
command's decision, including Strict's Deny for `reset --hard`.

Other commands follow [0.12.4](../0.12.4/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.12.5`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-archive-output.test.mjs`.
