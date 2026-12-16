# canonic/hub 0.1.31

Requires Shield `>=0.82.0, <1.0.0`. Reviewed against the Hub 0.87.0 CLI and
MCP catalog.

This version decides `hub mcp auth relay ADDRESS`, the stdio MCP server that
`hub setup` writes for agents without a headers helper. It starts Hub's
per-user credential manager, like `hub mcp auth headers`, and forwards MCP
messages to Hub's own loopback passthrough, which serves them with a stored
login. Hub refuses an address that is not `http://127.0.0.1` or a port its
passthrough does not hold.

| Request | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `hub mcp auth relay` with any address or options | Allow | Allow | Ask |
| `hub mcp auth relay --help` | Allow | Allow | Allow |

Run from a shell, the relay sends whatever arrives on standard input to the
remote MCP server, so Shield's rules for that server's tools don't see those
calls. Like `process exec` and `mcp workspace-launch`, Recommended allows it
and Strict asks. Agents that launch the relay from their MCP configuration
don't run it through Shield's command rules.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Other decisions follow [0.1.30](../0.1.30/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-auth-relay.test.mjs`.
