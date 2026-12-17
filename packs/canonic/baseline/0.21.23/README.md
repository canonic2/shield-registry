# Baseline permissions 0.21.23

Shield's MCP confirmation rule no longer names `protection_set`. Shield
removed the tool with its protected-file setting: agent settings files such as
`.mcp.json` follow the project's rules and `access_paths` like other files.
A Shield that still offers `protection_set` keeps asking for it, because
Baseline asks for every Shield tool it does not list.

Other behavior follows [0.21.22](../0.21.22/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-retired-protection.test.mjs`.
