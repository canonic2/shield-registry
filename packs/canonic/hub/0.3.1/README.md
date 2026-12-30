# canonic/hub 0.3.1

Requires Shield `>=0.87.0, <1.0.0`. Covers the commands Hub 0.95.0 and 0.97.0
added.

| Request | 0.3.0 | 0.3.1 |
| --- | --- | --- |
| `hub process recreate` and the `process_recreate` MCP tool | Ask | Allow |
| `hub update --check` | Ask | Allow |
| `hub update` | Ask | Ask, with its own reason |
| `hub hook approve` | Ask | Ask, with its own reason |
| Help for these commands | Ask | Allow |

Recreating replaces one container of a running Compose group and leaves the
other containers and named volumes alone, so it is allowed like
`hub process restart`. The new container is built from the project's
configuration. A file named with `--config`, or `config` over MCP, must be in an
approved read folder and away from protected files, as for `hub process run`.
Otherwise the request asks.

`hub update` replaces the installed executable. `hub hook approve` approves
commands that Hub then runs on the host for new checkouts, so a person should
decide.

Shield publishes the Codex executable prefixes `["hub"]`, `["hub.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-recreate-and-update.test.mjs`.
