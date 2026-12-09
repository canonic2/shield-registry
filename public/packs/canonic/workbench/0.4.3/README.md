# canonic/workbench 0.4.3

Requires Shield `>=0.81.0, <1.0.0`, the first release with
`mcp-tool-permissions-v1`.

Shield publishes an exact Allow permission for every Workbench MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Workbench
tools; Shield's policy decides each call. Shield still checks
`image_inspect` and `image_edit` file, mask and output paths against the
project's approved paths. Use absolute paths in image requests.

A call outside the approved paths still needs approval: Claude Code asks, and
Codex is refused with a one-time `request_approve` route. The native Allow
removes only the host's own prompt, not Shield's decision.

Updating from 0.4.2 adds Allow permissions for 21 more tools, including
Workbench 0.26's `page_resolve`, and extends them all to Codex; the pack
review lists each one.

Shield publishes the Codex executable prefixes `["workbench"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

See [0.4.1](../0.4.1/README.md) for additional Codex settings and
[0.4.0](../0.4.0/README.md) for Workbench commands, tools and path rules.

Regenerate with `node scripts/build-workbench-tool-permissions.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-tool-permissions.test.mjs`.
