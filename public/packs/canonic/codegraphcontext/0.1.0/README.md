# canonic/codegraphcontext 0.1.0

All CLI commands and all tools of the matched local stdio MCP server are
Allowed in Loose, Recommended and Strict, including shell execution, file
edits, removal, remote access and configuration changes when the tool offers
them. This pack deliberately trusts the selected installation and its settings.
The rules accept all arguments and future tool names. Other installed Shield
rules and host permissions still participate in the final decision.

The CLI runs from approved writable folders and matches bare commands, standard system locations, per-user
`.local/bin` and uv tool environments. MCP matching uses the server executable
and works with a different connection alias. Wrapper commands require their
own connection definition. Native Allow permissions cover the recorded tool
inventory. A newly introduced tool needs an inventory update for native Allow.

Requires Shield `>=0.82.0, <1.0.0`. Interface inventory reviewed 2026-12-12
against [upstream documentation or source](https://github.com/CodeGraphContext/CodeGraphContext/blob/main/src/codegraphcontext/tool_definitions.py).

Generate with `npm run build:pack -- codegraphcontext` and validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/shared/code-tools.test.mjs`.
