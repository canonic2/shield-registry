# Node permissions 0.7.1

Requires Shield `>=0.92.0, <1.0.0`, the first release that accepts execution trust
for approved write folders.

`node FILE` runs a script in any approved write folder without asking. That
includes the agent's temporary folders and its session scratchpad.

| Request | 0.7.0 | 0.7.1 |
| --- | --- | --- |
| `node FILE` with an existing script in the project | Allow | Allow |
| `node FILE` with an existing script in the session scratchpad or another approved write folder | Ask | Allow |
| `node FILE` with a script anywhere else, including a folder approved only for reading | Ask | Ask |
| `-e`, `-p`, `-r`, `--import` or a set `NODE_OPTIONS` | Ask | Ask |

Shield checks the script's real location, after links. The script itself can do
anything your account can, as a project script can.

Everything else follows [0.7.0](../0.7.0/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-working-scripts.test.mjs`.
