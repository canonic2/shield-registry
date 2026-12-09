# canonic/testrun 0.2.20

Testrun 0.22 can start commands, terminal programs and MCP clients. Shield asks
before opening those targets or sending them input. It also asks before running
goal files, accepting snapshots or saving a recorded session as a goal. Device
and browser policy carries forward from
[0.2.19](../0.2.19/README.md).

Shield publishes the Codex executable prefixes `["testrun"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Generate with `npm run build:pack -- testrun`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-targets.test.mjs`.
