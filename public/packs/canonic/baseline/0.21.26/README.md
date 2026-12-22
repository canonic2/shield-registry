# Baseline permissions 0.21.26

Shield commands that only show, check or preview are allowed from the shell,
like the matching MCP tools. Reviewed against Shield 0.91.0.

| Request | 0.21.25 | 0.21.26 |
| --- | --- | --- |
| `shield status` and `shield doctor` | Deny | Allow |
| `list`, `show`, `info`, `search`, `read` and `compare` commands, such as `shield rule list`, `shield history show ID` and `shield session mode show` | Deny | Allow |
| `shield policy evaluate FILE` with a file in an approved read folder | Deny | Allow |
| `--dry-run` with `shield setup`, `shield mcp setup` or `shield policy migrate` | Deny | Allow |
| Any of these with `--project`, `--config` or `--input` outside approved read folders, or `--cache-dir` or `--debug-log-dir` outside approved write folders | Deny | Ask |
| Commands that change policy, setup, requests or session modes | Deny | Deny |

Shield itself also refuses an agent's changing commands, so no pack or project
rule can allow them. Use Shield's MCP tools, which ask you to confirm the change.

Everything else follows [0.21.25](../0.21.25/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shield-inspection.test.mjs`.
