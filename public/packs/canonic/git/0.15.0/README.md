# Git permissions 0.15.0

Requires Shield `>=0.87.0, <1.0.0`.

Four new settings decide whether common Git actions ask. Each is `allow` by
default; choose `ask` to review every request.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `force_pushes` | `git push --force`, `-f`, `--force-with-lease` and `+BRANCH` | `main` and `master`, and pushes that don't name the remote and branch |
| `remote_branch_deletion` | `git push --delete`, `-d` and `:BRANCH` | `main` and `master`, `--mirror` and `--prune` |
| `remote_changes` | `git remote rename`, `remove`, `rm` and `set-url` | None |
| `hook_bypass` | `--no-verify` on `commit`, `rebase`, `merge` and `push`, and `git commit -n` | None |

0.14.1 asked about every `--force`, `+BRANCH` and deleting push, and about
`--no-verify` on `commit` and `rebase`. It allowed leased pushes to a named
branch, remote changes, and `--no-verify` on `merge` and `push`; now
`ask` reviews those too.

Deleting a remote branch, or replacing one without a lease, can delete commits
that exist nowhere else. A force push with a wildcard such as
`+refs/heads/*:refs/heads/*` always asks, because it can include `main`.

canonic/gate has the same `force_pushes`, `remote_branch_deletion` and
`remote_changes` settings.

Everything else carries forward from [0.14.1](../0.14.1/README.md).

Regenerate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-action-settings.test.mjs`.
