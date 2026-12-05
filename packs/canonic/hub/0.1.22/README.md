# canonic/hub 0.1.22

The Hub pack allows its supported sub-agent operations in every profile.
This includes CLI `agent attach` and `agent attach --resume-capture`,
and CLI and MCP operations for messaging, reporting and stopping agents.
Attachment takes keyboard control of the terminal. MCP terminal reads
continue to return bounded output owned by the calling connection.

Prompt files still need to be inside approved read roots and away from
protected paths. Hub still validates agent requests and applies its own
confirmation rules. See [0.1.20](../0.1.20/README.md) for other operations.

Generate with `node scripts/build-hub-agent-allow.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/hub-agent-allow.test.mjs`.
