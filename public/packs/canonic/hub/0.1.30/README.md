# canonic/hub 0.1.30

Requires Shield `>=0.82.0, <1.0.0`. Reviewed against Hub 0.84.0.

Run-report commands now check the project they select. Earlier releases
allowed them for any project path.

| Request | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `hub report list` with any filter or page, `hub report show ID`, and the `report_list` and `report_show` MCP tools | Allow | Allow | Allow |
| `hub report delete ID` and `hub report prune` previews | Allow | Allow | Allow |
| The same two commands with `--yes`, which permanently delete saved reports | Allow | Allow | Ask |
| Any of these with a project or configuration path outside approved read folders, or in credentials or agent settings | Ask | Ask | Ask |
| Other `hub report` commands | Allow | Ask | Ask |

The CLI check covers `--project`, `--config` and `--agent-config`. For MCP,
omit `project` or pass `.` to use the server's own project; any other relative
path asks, because Hub resolves it from its own folder. Hub's MCP server has no
tool that deletes reports.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Other decisions follow [0.1.29](../0.1.29/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-report-paths.test.mjs tests/packs/hub/hub-lint.test.mjs`.
