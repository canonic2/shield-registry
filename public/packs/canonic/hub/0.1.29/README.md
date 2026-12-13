# canonic/hub 0.1.29

Requires Shield `>=0.82.0, <1.0.0`.

`hub lint` and the `lint` MCP tool, added in Hub 0.83.0, are allowed in every
profile. They check agent instructions, skills and definitions for size limits,
schema errors and broken links, and change nothing. Hub refuses a path that
resolves outside the selected project. The MCP tool also gets a native Allow,
like every other Hub tool, so the agent does not prompt for it.

The pack names the 126 tools of the reviewed Hub MCP catalog and the retained
`agent_run_relay`. A tool a later Hub adds keeps the agent's own prompt until a
pack update reviews it. Updating from 0.1.28 adds three Allow permissions.

Hub 0.83.0 returns `agent_run` results through MCP Tasks. Its name, effects and
decision are unchanged.

Local CLI agent starts attach in the foreground by default. `--background`
returns the launch result instead; MCP starts remain in the background. Both
CLI modes retain Allow in every profile, with prompt files restricted to
approved readable paths away from credentials and agent settings.

The `trace_list` and `trace_show` MCP tools read retained spans in the selected
project and are allowed in every profile, with native Allow permissions.
`hub trace list`, `hub trace show` and `hub trace prune` previews are allowed
in every profile. Reading traces across registered local projects with
`--all-projects` requires review. Applying retention with `trace prune --yes`
permanently removes inactive records past the configured age; Loose and
Recommended allow it, and Strict asks. Project and configuration arguments must
stay in approved read folders away from credentials and agent settings.
Assignment tags change metadata and preserve agent-start permissions and
prompt-file protections. Existing run-report decisions remain available.

Shield publishes the Codex executable prefixes `["hub"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Other decisions follow [0.1.28](../0.1.28/README.md).

Regenerate with `npm run build:pack -- hub`.
Validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-lint.test.mjs tests/packs/hub/hub-agent-traces.test.mjs`.
