# canonic/hub 0.2.2

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Hub 0.92.0, which added
commands that read an agent's terminal, end its running turn and answer its
questions.

| Request | 0.2.1 | 0.2.2 |
| --- | --- | --- |
| `hub agent read` | Ask | Allow |
| `hub agent interrupt` and the `agent_interrupt` MCP tool | Ask | Allow |
| `hub agent answer` and the `agent_answer` MCP tool | Ask | Allow |

Reading a terminal sends the agent nothing. Interrupting and answering steer an
agent the way `hub agent message` does. Hub refuses to answer permission
prompts through them, and `agent_input.block_on_prompt: true` in the project's
`hub.yml` refuses both at any prompt.

The other options Hub 0.92.0 added need no new decisions: `--resume` and
`--end-on-done` on `agent start`, `rendered` and `tail` on
`agent_terminal_read`, and `--cwd` on `process exec`, which Hub limits to
folders inside the checkout.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.2.1](../0.2.1/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-agent-turns.test.mjs`.
