# canonic/gate 0.3.1

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Gate 0.44.0, which added
the `cherry_pick` MCP tool, removal of several worktrees in one call, and
deletion of branches on a remote.

| Request | 0.3.0 | 0.3.1 |
| --- | --- | --- |
| `cherry_pick` MCP tool in the approved project | Allow, as an unlisted tool | Allow |
| `cherry_pick` with a `config` outside approved read folders | Allow | Deny, as for other tools |
| `worktree_remove` with `paths` inside approved write folders | Ask | Allow |
| `worktree_remove` with any of `paths` outside them or in a protected folder | Ask | Ask |
| `worktree_remove_preview` with any of `paths` outside approved read folders | Allow | Ask, as for `path` |
| `branch_remove` with `remote` and `force` | Allow | Ask |
| `gate branch remove --remote NAME --force`, or `gate branch -D --remote NAME` | Allow | Ask |

A forced deletion on a remote can delete commits that exist nowhere else, for
everyone who uses that remote. Its previews stay allowed: `--dry-run`,
`dry_run` and `branch_remove_preview`. Without `force`, Gate deletes only
branches whose changes are kept elsewhere, and that stays allowed, as does
forced deletion of local branches.

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-batch-removal.test.mjs`.
