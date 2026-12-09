# canonic/rust 0.2.12

Shield publishes the Codex executable prefixes `["cargo"]`, `["~/.cargo/bin/cargo"]` when it
publishes native rules for this pack in an explicit-policy project. It writes each `~/` path both as written and as the account's absolute
path, so Codex matches either spelling. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Requires Shield with `codex-executable-prefixes-v1` and `codex-home-executable-prefixes-v1` (0.81.0 or later). See the
[previous guide](../0.2.11/README.md) for command and tool policy.

Regenerate with `npm run build:pack -- rust`.
