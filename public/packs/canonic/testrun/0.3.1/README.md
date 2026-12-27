# canonic/testrun 0.3.1

Requires Shield `>=0.87.0, <1.0.0`. Covers the terminal evidence additions
following Testrun 0.29.0. The CLI reads a local recording with
`snapshot render FILE [--at-ms N]`. A file outside approved read folders
asks for review. Rendering uses Testrun's own evidence storage and does
not start a program or replace an expected snapshot.

`observe --screenshot` and MCP `observe` with `screenshot: true` read an
already connected terminal or command and use that same storage. No extra
path or server is selected. Program, suite and snapshot settings, published
tools and retained aliases carry forward from [0.3.0](../0.3.0/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/terminal-recordings.test.mjs`.
