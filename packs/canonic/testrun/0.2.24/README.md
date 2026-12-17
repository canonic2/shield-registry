# canonic/testrun 0.2.24

Requires Shield `>=0.82.0, <1.0.0`.

Built-in help for the commands that run programs is Allow in every profile.
`--help` and `-h` print help and exit before the command starts, so
`testrun suite run --help` no longer asks as if it ran a suite.

| Request | With `--help` or `-h` | Otherwise |
| --- | --- | --- |
| `testrun suite run` | Allow | Ask |
| `testrun snapshot accept` | Allow | Ask |
| `testrun connect --kind KIND` | Allow | Ask |
| `testrun act --target` with a program target | Allow | Ask |
| `testrun disconnect --save-goal PATH` | Allow | Ask |

Help is Allow with any other options, including ones this pack doesn't know. A
help flag after `--` is a program argument or a goal path, so the command's
review still applies.

Everything else carries forward from [0.2.23](../0.2.23/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-help.test.mjs`.
