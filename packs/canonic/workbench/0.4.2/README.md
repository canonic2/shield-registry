# canonic/workbench 0.4.2

Requires Shield `>=0.79.0, <1.0.0`, the first release with
`claude-mcp-permissions-v1`.

Shield publishes an exact Claude Code Allow permission for `image_edit` on
the matched Workbench MCP server. In a Shield-enrolled Claude session, Shield
still checks the source file, mask files and output destination against the
project's approved paths. Use absolute paths in image requests.

Shield publishes the Codex executable prefixes `["workbench"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

See [0.4.1](../0.4.1/README.md) for additional Codex settings and
[0.4.0](../0.4.0/README.md) for Workbench commands, tools and path rules.

Regenerate with `node scripts/build-workbench-claude-mcp.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-claude-mcp.test.mjs`.
