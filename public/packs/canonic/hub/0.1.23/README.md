# canonic/hub 0.1.23

The `agent_run_relay` MCP tool uses the same decision as `agent_start`.
All profiles let Hub run a foreground Codex or Claude Code agent in a
workspace. The starting MCP client presents the child's questions, and the
operator supplies any answer or approval through the client. A follow-up
using a token Hub issued to the starting connection uses the same permission.

See [0.1.22](../0.1.22/README.md) for the rest of the agent operations and
[0.1.20](../0.1.20/README.md) for other Hub permissions.

Generate with `node scripts/build-hub-agent-relay.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/hub-agent-relay.test.mjs`.
