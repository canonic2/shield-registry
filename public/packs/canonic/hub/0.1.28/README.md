# canonic/hub 0.1.28

Requires Shield `>=0.82.0, <1.0.0`, the first release that admits more
than 64 `mcp-tool-permissions-v1` tools per integration.

Shield publishes an exact Allow permission for every Hub MCP tool on the
matched server to every agent it supports: Claude Code permission rules and
Codex per-tool approval settings. The agent no longer prompts for Hub tools;
Shield's policy decides each call. Shield still asks, in each profile where
earlier releases asked, before Compose checks, lenient config checks, private
process output, proxy endpoint, route and connection changes, and non-default
proxy controllers, and the strict profile still asks before workspace, task,
process and plugin changes and refuses `workspace_remove` calls that discard
changes or forget the workspace.

Claude Code shows those Asks as its own prompt. Codex refuses them with a
one-time `request_approve` route in projects with explicit policy. The native
Allow removes only the agent's own prompt, not Shield's decision.

Hub's `report_list` and `report_show` read saved foreground-run reports
for the selected project and change nothing. They are allowed in every profile,
like `task_show` and `workspace_show`; earlier releases asked about them
outside Loose as unlisted tools.

The CLI forms are reviewed too. `hub report list` and `hub report show ID`
are allowed in every profile. `hub report delete ID` and `hub report prune`
without `--yes` only preview and are allowed; with `--yes` they permanently
delete saved reports, which Loose and Recommended allow and Strict asks about.
Earlier releases asked about every `hub report` form outside Loose.

The permissions cover the 123 tools of Hub's current MCP catalog and the
retained `agent_run_relay`. A tool a later Hub adds keeps the agent's own
prompt until a pack update reviews it. Updating from 0.1.27 adds these 124
Allow permissions; the pack review lists each one.

Shield publishes the Codex executable prefixes `["hub"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

See [0.1.26](../0.1.26/README.md) and earlier guides for command and tool
policy.

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-tool-permissions.test.mjs`.
