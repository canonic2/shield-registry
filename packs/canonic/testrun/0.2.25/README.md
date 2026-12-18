# canonic/testrun 0.2.25

Requires Shield `>=0.87.0, <1.0.0`. Input sent to a connected program follows
the new `program_input` setting, which is `allow` by default. QA of a CLI
connects it as a `command` or `terminal` target and drives it with `act`:
the typed text, keys and MCP calls are the test itself, so by default they no
longer ask.

| Request | 0.2.24 | 0.2.25 |
| --- | --- | --- |
| `act` on a `command:`, `terminal:` or `mcp:` target, MCP or CLI | Ask | `program_input`: Allow by default, Ask with `ask` |
| `connect --kind command` or `--kind terminal` | Ask | Ask |
| `disconnect --save-goal`, `suite run`, `snapshot accept` | Ask | Ask |

Connecting the program keeps its review, so you still decide which program
runs. With `program_input: allow`, Shield doesn't inspect what the agent types
into it: a connected shell runs whatever command line is typed. Set
`program_input: ask` to review each input, as 0.2.24 did. Host files named in
`act` actions keep their path checks either way.

Everything else carries forward from [0.2.24](../0.2.24/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-input.test.mjs`.
