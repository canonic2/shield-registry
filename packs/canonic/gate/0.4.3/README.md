# canonic/gate 0.4.3

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Gate 0.47.0.

## Leased pushes with an explicit destination

To push the checked-out branch to a different remote branch from the CLI, name
the remote and `--destination`. For example, `gate push -r acme origin
--destination review --force-with-lease OID` (or with `HEAD` as the source
branch) targets `origin/review`. These pushes follow `force_pushes`, which
defaults to `allow`. Choose `ask` to review them.

`--destination` and MCP `destination_branch` reject `main`, `master`, `HEAD`,
`@`, refspecs containing `:`, and empty or whitespace values (even when a
source branch is also named). MCP leased pushes also require a non-empty
`remote`, while keeping 0.4.1's handling of pushing `HEAD` or `main` onto a
named feature `destination_branch`.

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.4.2](../0.4.2/README.md).

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-leased-destination.test.mjs`.
