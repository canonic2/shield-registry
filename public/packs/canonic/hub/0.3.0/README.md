# canonic/hub 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

Two new settings decide whether common Hub actions ask. Each is `allow` by
default; choose `ask` to review every request.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `workspace_removal` | `hub workspace remove` with `--confirm` or `--forget`, and the `workspace_remove` MCP tool. With `ask`, also the `workspace_data_reset` MCP tool | `--discard-changes` and `hub workspace data-reset --confirm` on the command line |
| `public_routes` | Creating, renaming, pausing, resuming and updating proxy endpoints and routes, from the CLI and over MCP | Deleting them, connecting and revoking, and any controller other than Canonic's |

Removing a workspace deletes its checkout, merged branches and data unless you
keep them. Reviews and previews never ask.

Over MCP, Hub also asks for its own confirmation before it deletes anything. To
let Shield be the only one that asks, set `workspace_removal: ask` here and turn
Hub's confirmation off in `.hub/config.yml`:

```yaml
approvals:
  workspace_remove: allow
  workspace_data_reset: allow
```

With both at `allow`, the MCP tools delete without any prompt, including
uncommitted files with `discard_changes`.

`hub -- COMMAND`, with an optional `--project` or `-w`, and
`hub workspace create NAME -- COMMAND` no longer ask. They run a program the way
`hub process exec` does, which was already allowed.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.2.2](../0.2.2/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-action-settings.test.mjs`.
