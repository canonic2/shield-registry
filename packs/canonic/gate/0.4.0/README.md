# canonic/gate 0.4.0

Requires Shield `>=0.87.0, <1.0.0`.

Three new settings decide whether common Gate actions ask, from the CLI and
over MCP. Each is `allow` by default; choose `ask` to review every request.
Previews never ask.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `force_pushes` | `gate push --force-with-lease` and `push` with `force_with_lease` | `main` and `master`, and pushes that don't name the remote and branch |
| `remote_branch_deletion` | `gate branch remove --remote`, `gate branch -d` or `-D` with `--remote`, and `branch_remove` with `remote` | Forced deletion of `main` or `master`, or of more than 8 branches in one MCP call |
| `remote_changes` | `gate remote rename`, `remove` and `rm`, and `remote_rename` and `remote_remove` | `remote set-url`, which changes where pushes go |

0.3.1 asked about remote changes and forced remote deletion. It allowed leased
pushes to a named branch and unforced remote deletion; now `ask` reviews those
too.

A forced deletion on a remote can delete commits that exist nowhere else.
Without `--force`, Gate deletes only branches whose changes are kept elsewhere.

canonic/git has the same settings.

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-action-settings.test.mjs`.
