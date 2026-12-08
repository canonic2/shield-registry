# canonic/hub 0.1.26

The opt-in `codex_host_hub_commands` setting lets Codex call named Hub CLI
commands outside its sandbox in all profiles. Shield evaluates each whole
invocation and applies the active profile's Allow, Ask or Deny. A covered Ask
stops before Hub runs and follows Shield's exact-request review. Hub's own
confirmations still apply. The existing inspection setting remains available.

```sh
shield pack configure canonic/hub --set codex_host_hub_commands=enabled
```

Restart Codex after Shield publishes the rules. Use the command words immediately
after the executable. Leading project, config and JSON options, workspace-shell
shortcuts, private worker commands and future subcommands keep the normal host
path. MCP calls use the native MCP approval hook. See the
[0.1.25 guide](../0.1.25/README.md) for supported executable spellings.

## Hub 0.81.0

`hub process exec --all-workspaces --dry-run -- PROGRAM` lists the selected
project's workspaces without running the program. Loose and Recommended allow
the preview within approved read roots, and Strict asks, as it does for other
`hub process exec` forms. Running the program across every workspace
requires approval in all profiles. Options after `--` belong to the child
program. Single-workspace execution keeps its existing decisions.

Hub 0.81.0 is the first verified version that exposes `agent_run` and omits
`agent_run_relay`. Use `agent_run` on Hub 0.81.0 and reconnect the client.
The earlier name keeps its permissions and fixtures. Removal is deferred until
the first published omission is verified and followed by three feature releases.

## Public command inventory

| Hub command | Subcommands |
| --- | --- |
| `task` | `show`, `update`, `history`, `export`, `import`, `step list`, `step next`, `step add`, `step update`, `step remove`, `check add`, `check update`, `check remove`, `note add`, `note update`, `note remove` |
| `agent` | `start`, `list`, `show`, `message`, `stop`, `report`, `watch`, `wait`, `attach` |
| `plugin` | `list`, `show`, `enable`, `disable`, `reset`, `binding list`, `binding add`, `binding remove`, `context show`, `prepare`, `launch`, `workflow run`, `workflow resume`, `workflow list`, `workflow show`, `workflow reconcile`, `workflow abandon`, `check` |
| `proxy` | `login`, `logout`, `projects`, `status`, `deliveries`, `endpoint create`, `endpoint rename`, `endpoint pause`, `endpoint resume`, `endpoint delete`, `route create`, `route update`, `route delete`, `revoke`, `connect` |
| `mcp` | `add`, `app create`, `auth setup`, `auth logout`, `auth list`, `auth show`, `auth headers`, `auth manager status`, `auth manager stop`, `auth manager drain`, `catalog show`, `catalog probe`, `catalog import`, `serve`, `setup` |
| `setup` | Standalone command |
| `config` | `secrets-sync`, `check`, `plan`, `schema` |
| `secret` | `approve` |
| `init` | Standalone command |
| `workspace` | `prepare`, `attach`, `create`, `remove`, `data-reset`, `list`, `show` |
| `shell` | Standalone command |
| `process` | `pause`, `resume`, `stats`, `list`, `run`, `exec`, `restart`, `stop`, `forget`, `logs`, `url`, `gateway enable`, `gateway disable`, `gateway status` |
| `status` | Standalone command |
| `docs` | `list`, `search`, `read` |
| `operation` | `list`, `show`, `cancel` |
| `manager` | `blocker list`, `status`, `stop`, `drain` |
| `doctor` | Standalone command |

The prefix set also covers `hub help`, subcommand help, `--help`, `-h`, `--version`,
`-V`, the `secrets approve` alias and the retained `process shell` form.

These private helpers keep their existing host path.

- `__mcp-worker`
- `__mcp-installation`
- `process-guard`
- `hook-child`
- `agent-terminal-owner`
- `process-gateway`
- `terminal-child`
- `sandbox-child`
- `manager start`
- `mcp workspace-headers`
- `mcp workspace-launch`
- `mcp auth manager serve`
- `mcp auth manager transport`
- `mcp auth manager standby`

Generate with `node scripts/build-hub-command-prefixes.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub scripts/hub-command-prefixes.test.mjs`.
