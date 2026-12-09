# canonic/testrun 0.2.21

Requires Shield `>=0.82.0, <1.0.0`, the first release that admits more
than 64 `mcp-tool-permissions-v1` tools per integration.

Shield publishes an exact Allow permission for every Testrun MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Testrun
tools; Shield's policy decides each call. Shield still asks before opening
command, terminal or MCP targets or sending them input, running goal files,
accepting snapshots or saving a goal, and applies the earlier releases' build,
browser and host-file decisions for each profile.

Claude Code shows those Asks as its own prompt. Codex refuses them with a
one-time `request_approve` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

The permissions cover the 78 tools of Testrun 0.22 and the retained
`testrun_docs_list`, `testrun_docs_read` and `testrun_docs_search`
aliases. A tool a later Testrun adds keeps the agent's own prompt until a pack
update reviews it. Updating from 0.2.20 adds these 81 Allow permissions; the
pack review lists each one.

Shield publishes the Codex executable prefixes `["testrun"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

See [0.2.20](../0.2.20/README.md) for program targets, suites and snapshots,
and earlier guides for device and browser policy.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/testrun-tool-permissions.test.mjs`.
