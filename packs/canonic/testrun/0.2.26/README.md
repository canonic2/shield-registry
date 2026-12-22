# canonic/testrun 0.2.26

Requires Shield `>=0.87.0, <1.0.0`. Covers Testrun 0.27.0, which acts on
several items in one call.

| Request | 0.2.25 | 0.2.26 |
| --- | --- | --- |
| `app_install` with every entry of `paths` inside approved read folders | Allow | Allow |
| `app_install` with any entry of `paths` outside them | Allow | Ask |
| `app install` with several files, any of them outside | Ask | Ask |

Update to this version before using Testrun 0.27.0 or later: 0.2.25 checks only
the single `path` of `app_install`. Arrays of target, app, preview,
recording, action, operation, investigation and collector IDs name no host
files and stay Allow, as do the application names in `project_show`
`projects`.

Everything else carries forward from [0.2.25](../0.2.25/README.md).

Shield publishes the Codex executable prefixes `["testrun"]`, `["testrun.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Regenerate with `npm run build:pack -- testrun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/install-paths.test.mjs`.
