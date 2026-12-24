# canonic/testrun 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

Three new settings decide whether common Testrun actions ask, from the CLI and
over MCP. Each is `allow` by default; choose `ask` to review every request, as
0.2.26 did. They join `program_input`, which covers input sent to a connected
program.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `program_connections` | `connect --kind command`, `terminal` or `mcp` | None |
| `suite_runs` | `suite run` and `suite_run` | A root, goal, configuration or report folder outside the approved folders |
| `snapshot_updates` | `snapshot accept`, `snapshot_accept`, and a suite run with `--update-snapshots` or `updateSnapshots` | A root, goal or configuration outside the approved folders |

A connected program, and the programs and fixtures a suite starts, run without
Shield checking them. Set `program_connections` or `suite_runs` to `ask` to
decide which ones run. `disconnect --save-goal` still asks.

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.2.26](../0.2.26/README.md).

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/action-settings.test.mjs`.
