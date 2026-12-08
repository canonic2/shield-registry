# canonic/testrun 0.2.20

Testrun 0.22 can start commands, terminal programs and MCP clients. Shield asks
before opening those targets or sending them input. It also asks before running
goal files, accepting snapshots or saving a recorded session as a goal. Device
and browser policy and the optional Codex host prefixes carry forward from
[0.2.19](../0.2.19/README.md).

Generate with `npm run build:pack -- testrun`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-targets.test.mjs`.
