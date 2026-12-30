# canonic/testrun 0.3.2

Requires Shield `>=0.87.0, <1.0.0`. Covers Testrun 0.32.0's `testrun update`
command across standard, per-user and configured Windows installations.

- `testrun update` downloads and replaces the installed executable and its
  bundled resources outside the project folder, so it asks for review.
- `testrun update --check`, `testrun update --help` and `testrun update -h`
  inspect version or help information without modifying files, so they stay
  Allow. Flags after `--` or consumed as option values do not bypass the
  update review.

All host-file checks, program, suite and snapshot settings, published tools and
retained aliases carry forward from [0.3.1](../0.3.1/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/self-update.test.mjs`.
