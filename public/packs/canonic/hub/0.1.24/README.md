# canonic/hub 0.1.24

The `agent_run` MCP tool lets Hub run a foreground Codex or Claude Code
agent in a workspace. The starting MCP client presents the child's questions
and approvals for the operator to answer. All profiles allow the call and
follow-ups using a token Hub issued to the starting connection.

Hub versions that expose `agent_run_relay` use the same permission. Its
coverage remains until three subsequent Hub feature releases after the
first published release that uses only `agent_run`. Verify that release
before starting the retirement window.

See [0.1.22](../0.1.22/README.md) for other agent operations and
[0.1.20](../0.1.20/README.md) for other Hub permissions.

Generate with `node scripts/build-hub-agent-run.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub scripts/hub-agent-run.test.mjs`.
