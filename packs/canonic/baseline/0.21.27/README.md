# Baseline permissions 0.21.27

`sort` can write its result to a file without asking, like a shell redirection.

| Request | 0.21.26 | 0.21.27 |
| --- | --- | --- |
| `sort -o OUTPUT INPUT` or `--output=OUTPUT`, with `INPUT` in an approved read folder and `OUTPUT` in an approved write folder | Ask | Allow |
| The same with either file outside those folders, a credential folder as input, or `.git` or Shield's own files as output | Ask | Ask |
| `-T`, `--compress-program`, `--files0-from` or `--random-source` | Ask | Ask |

The project and the agent's temporary folders, including its session scratchpad,
are approved write folders. `sed -n '/PATTERN/w OUTPUT' INPUT` already follows
the same path checks and is unchanged.

Everything else follows [0.21.26](../0.21.26/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-sort-output.test.mjs`.
