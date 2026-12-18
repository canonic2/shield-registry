# canonic/hub 0.2.1

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Hub 0.90.0, which added
commands that summarize, compare, benchmark and export run reports.

| Request | 0.2.0 | 0.2.1 |
| --- | --- | --- |
| `hub report summary`, `compare`, `benchmark` and `export` | Ask | Allow |
| The `report_summary`, `report_compare` and `report_benchmark` MCP tools | Ask | Allow |
| `--baseline` with a file outside approved read folders, or in credentials or agent settings | Ask | Ask |
| `--save-baseline`, `--output` or `-o` with a file outside approved write folders, or in credentials or agent settings | Ask | Ask |
| Any of these with a project or configuration path outside approved read folders | Ask | Ask |

`--output` and `--save-baseline` replace the file they name. The MCP tools
read and write no files of their own. Exports leave out prompts, responses and
native session IDs.

Hub 0.90.0 also deletes a removed workspace's record by default. Its own
confirmation still covers that removal, and `--confirm`, `--discard-changes`
and `--forget` keep their reviews; `--keep record` needs none.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.2.0](../0.2.0/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-report-analysis.test.mjs`.
