# canonic/hub 0.1.27

Shield publishes the Codex executable prefixes `["hub"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Requires Shield with `codex-executable-prefixes-v1`. See the
[previous guide](../0.1.26/README.md) for command and tool policy.

Regenerate with `npm run build:pack -- hub`.
