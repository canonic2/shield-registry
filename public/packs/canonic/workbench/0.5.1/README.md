# canonic/workbench 0.5.1

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Workbench 0.29.0.

| Request | 0.5.0 | 0.5.1 |
| --- | --- | --- |
| The `project_setup` MCP tool in Claude Code and Codex | Allow, without a native permission | Allow, with a native permission |
| `workbench setup` that only prepares the project, or with `--dry-run` | Allow | Allow |
| `workbench setup` with `--agent`, `--select`, `--scope user`, `--remove`, `--tool-permissions` or `--reset-tool-permissions` | Allow | Ask |
| `workbench setup` with `--project` or `--config` in a folder approved only for reads | Allow | Ask |
| `workbench runtime install --file` with an archive outside approved read folders | Allow | Ask |

`project_setup` creates only the files a project is missing. It changes no agent
settings and replaces no files. The native permission lets Claude Code and Codex
run it without their own prompt.

`workbench setup` with an agent option registers Workbench with that agent and
sets its tool permissions, like `workbench mcp setup`, which also asks.
`workbench runtime install` without `--file` downloads the browser runtime for
the installed version and stays allowed.

Shield publishes the Codex executable prefixes `["workbench"]`, `["workbench.cmd"]`, `["workbench.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.5.0](../0.5.0/README.md).

Regenerate with `npm run build:pack -- workbench`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-project-setup.test.mjs`.
