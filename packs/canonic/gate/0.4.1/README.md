# canonic/gate 0.4.1

Requires Shield `>=0.87.0, <1.0.0`.

A Gate MCP `push` with `force_with_lease` now checks `destination_branch` as
well as `branch` when deciding which remote branch is rewritten. Naming a
feature branch in `destination_branch` without passing `branch` (or while
pushing `HEAD` or `main` onto that feature branch) now follows `force_pushes`
instead of asking for `branch`.

Protected and unresolved remote targets—`main`, `master`, `heads/main`,
`refs/heads/main`, `HEAD`, `@`, empty values, refspecs targeting those
branches, calls that name neither `branch` nor `destination_branch`, and calls
outside approved project roots—still ask with either value of `force_pushes`.

Reviewed against Gate 0.47.0: `gate update` asks before downloading and
replacing the installed Gate executable. `gate update --check` (with optional
`--json`, `--project`, `-C` or `--config`) and built-in help (`--help`, `-h`,
`gate help update`) are allowed; unknown options or operands on `gate update`
still ask.

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.4.0](../0.4.0/README.md).

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-leased-push-destination.test.mjs`.
