# canonic/hub 0.3.1

Requires Shield `>=0.87.0, <1.0.0`. Covers the commands Hub 0.95.0 and 0.97.0
added.

| Request | 0.3.0 | 0.3.1 |
| --- | --- | --- |
| `hub process recreate` and the `process_recreate` MCP tool | Ask | Allow |
| `hub update --check` | Ask | Allow |
| `hub update` | Ask | Ask, with its own reason |
| `hub hook approve` | Ask | Ask, with its own reason |
| Help for these commands | Ask | Allow |

Recreating replaces one container of a running Compose group and leaves the
other containers and named volumes alone, so it is allowed like
`hub process restart`. The new container is built from the project's
configuration. A file named with `--config`, or `config` over MCP, must be in an
approved read folder and away from protected files, as for `hub process run`.
Otherwise the request asks.

`hub update` replaces the installed executable. `hub hook approve` approves
commands that Hub then runs on the host for new checkouts, so a person should
decide.

When `-w` or `--workspace` appears before a subcommand (such as
`hub -w acme task show --json`), the review now explains that Hub does not
accept `-w` before a subcommand and suggests placing `-w` after it
(`hub task show -w acme`). `hub -w WORKSPACE -- COMMAND` and bare
`hub -w WORKSPACE` keep their existing decisions.

`hub process exec --config` and MCP `process_exec` `config` now check their
configuration file against approved read folders away from protected paths.
`agent-start-files` declares `--background`, `--end-on-done`, `--resume` and
`--tag`, and `cli-trace-project-paths` / `cli-report-project-paths` match
expanded per-user `~/.local/bin/hub` paths.

## Retirement status

Hub has 20 published feature releases from 0.67.0 through 0.97.0 (excluding
patch 0.78.1). The retained legacy forms below exceed the three-feature-release
window and remain retained for compatibility with older Hub installations:

- First absent in published Hub 0.67.0 (19 subsequent feature releases; eligible
  since 0.80.0): CLI `process shell` (replaced by `shell`), `docs read --start-line`,
  MCP `dry_run` preview flags (replaced by `*_preview` tools), CLI
  `mcp catalog SERVER --from FILE` (replaced by `mcp catalog import`), and MCP
  `config_check` `lenient: true` (replaced by `config_check_compose`).
- First absent in published Hub 0.78.0 (18 subsequent feature releases; eligible
  since 0.81.0): task work status options (`--work-status`, `--reason`, `--result`).
- First absent in published Hub 0.81.0 (15 subsequent feature releases; eligible
  since 0.85.0): MCP `agent_run_relay` (replaced by `agent_run`).

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-recreate-and-update.test.mjs`.
