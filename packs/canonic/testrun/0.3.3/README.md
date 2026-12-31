# canonic/testrun 0.3.3

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Testrun 0.32.0.

- MCP `suite_run` and `snapshot_accept` now check `/config` against approved
  read folders, matching CLI `suite run --config` and `snapshot accept --config`.
- CLI and MCP `connect` now check `--root`/`/root` against approved write
  folders and `--config`/`/config` against approved read folders.
- `connect` and `act` review grammars now declare every value-taking option so
  `--help` or `-h` passed as an option value cannot bypass
  `program_connections: ask` or `program_input: ask`. Real `--help` and `-h`
  flags stay Allow.
- `snapshot accept`, `snapshot_accept`, `suite_run` with `updateSnapshots: true`
  and `project_start` check their written roots and goal paths against approved
  write folders.

## Retirement status

The retained legacy forms below were first verified absent in published Testrun
0.20.0, with ten subsequent published feature releases through 0.32.0 (0.23.0,
0.24.0, 0.25.0, 0.26.0, 0.27.0, 0.28.0, 0.29.0, 0.30.0, 0.31.0, 0.32.0; patch
0.23.1 excluded; eligible since 0.25.0). They remain retained for compatibility
with older Testrun installations:

- `testrun_docs_list`, `testrun_docs_search`, `testrun_docs_read` (replaced by
  `docs_list`, `docs_search`, `docs_read`).
- `project_init_preview` `planDigest`, `storage_apply` boolean `replace`, and
  legacy `project_init` `dryRun` / `offset` / `--start-line` fixtures.

All other host-file checks, self-update rules, settings and published tools
carry forward from [0.3.2](../0.3.2/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-paths.test.mjs`.
