# canonic/workbench 0.5.3

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Workbench 0.32.0.

| Request | 0.5.2 | 0.5.3 |
| --- | --- | --- |
| `workbench update` (and unknown options or operands) | Allow | Ask |
| `workbench update --check`, `--help` and `-h` | Allow | Allow |
| `workbench manager run --private` (stdin JSON requests) | Allow | Ask |
| `workbench mcp __worker` (internal IPC worker) | Allow | Ask |
| Standalone CLI installs under `~/.local/share/workbench/releases/` and `%LOCALAPPDATA%\Canonic\Workbench\releases\` | Unmatched | Covered |

- `workbench update` downloads a release archive and replaces the installed
  executable outside the project folder, so it asks for review. `--check`,
  `--help`, `-h` and `workbench help update` inspect version or help output
  without changing files and stay Allow.
- `workbench manager run --private` accepts arbitrary JSON requests on standard
  input (replacing removed `workbench host`), and `workbench mcp __worker`
  connects to a caller-supplied IPC root. Both ask unless requesting help.
- All 23 published MCP tools, path checks and native permissions match
  Workbench 0.32.0 unchanged.

## Retirement status

- `workbench serve --handoff`: first absent in published Workbench 0.25.0;
  six subsequent feature releases published (0.26.0, 0.27.0, 0.28.1, 0.29.0,
  0.30.0, 0.31.0). Eligible for retirement; no dedicated rule exists.
- `workbench host`: replaced by `workbench manager run --private`; first absent
  in published Workbench 0.28.1; subsequent feature releases 0.29.0, 0.30.0,
  0.31.0 (and 0.32.0). Retained in `cli-internal-input` as a zero-cost Ask
  safeguard for older installations.

Shield publishes the Codex executable prefixes `["workbench"]`, `["workbench.cmd"]`, `["workbench.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.5.2](../0.5.2/README.md).

Regenerate with `npm run build:pack -- workbench`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-self-update.test.mjs`.
