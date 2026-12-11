# canonic/testrun 0.2.22

Testrun 0.22 setup takes `--project <PATH>` on `testrun setup` and
`testrun mcp setup`. Setup writes the project's agent configuration into that
folder, so it must be inside the approved write roots; a `--dry-run` only reads
it and needs the approved read roots. A folder outside them asks in every
profile. Setup without `--project` uses the current project and stays Allow, as
does user-scope registration.

Everything else carries forward from [0.2.21](../0.2.21/README.md), including the
native Allow for every Testrun MCP tool.

Shield publishes the Codex executable prefixes `["testrun"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/setup-project.test.mjs`.
