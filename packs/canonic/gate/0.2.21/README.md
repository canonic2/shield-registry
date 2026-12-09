# canonic/gate 0.2.21

Requires Shield `>=0.82.0, <1.0.0`, the first release that admits more
than 64 `mcp-tool-permissions-v1` tools per integration.

Shield publishes an exact permission for every Gate MCP tool on the matched
server to every agent it supports: Claude Code permission rules and Codex
per-tool approval settings. Each tool is a native Allow, so the agent no longer
prompts for Gate tools and Shield's policy decides each call. Shield still asks,
in each profile where earlier releases asked, before forced adds, amends in
Strict, pushes in Strict, forced pushes to `main` or `master`, discards,
forced branch removal, remote changes, session removal, applying migrations and
project setup for other agents, and it keeps the approved-path checks for
config reads.

In the Strict profile, `session_remove`, `remote_set_url`, `remote_rename`
and `remote_remove` are a native Deny: Shield refuses every call to them
there, so the agent blocks them before the call.

From a Hub-managed linked worktree, Shield 0.75.0 and later verify an explicit
Gate MCP `project` that names the worktree's main checkout, so `rebase` and a
fast-forward-only `merge` there follow `mcp-rebase` and `mcp-merge` like a
call in that checkout.

Claude Code shows Shield's Asks as its own prompt. Codex refuses them with a
one-time `request_approve` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

The permissions cover the 66 tools the pack reviews, including the retained
`gate_docs_list`, `gate_docs_read` and `gate_docs_search` aliases. A tool a
later Gate adds keeps the agent's own prompt until a pack update reviews it.
Updating from 0.2.20 adds these 66 permissions; the pack review lists each one.

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

See [0.2.19](../0.2.19/README.md) and earlier guides for command and tool
policy.

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tool-permissions.test.mjs`.
