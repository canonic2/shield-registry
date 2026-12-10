# canonic/gate 0.2.22

Reviewed against Gate 0.39.0. Requires Shield `>=0.82.0, <1.0.0`.

`gate rm` asks in every profile before deleting tracked working files. The
index-only form, `gate rm --cached`, is allowed in approved writable projects
in every profile. Gate checks literal worktree-relative paths, ownership and
Git changes before either operation. Shield checks the invocation folder and
explicit project and policy paths. Built-in help and a call with no file
operands can run so Gate can show usage. If Shield cannot resolve the option
structure, use the documented invocation with literal paths after `--`.

The usual fetch and push decisions apply when Gate infers a bound remote.
Branch removal keeps the ordinary decision for branches whose changes are
already in a kept ref. Forced removal retains its review and Strict refusal.
Ordinary recovery can restore files from an interrupted removal without
replacing an existing working file.

Gate 0.39.0 exposes 62 MCP tools, including `docs_list`, `docs_read` and
`docs_search`. The pack also keeps the reviewed `gate_docs_*` aliases and
`worktree_repair` for older Gate installs. Retirement is deferred pending
three published Gate feature releases after the first verified published
absence. See [0.2.21](../0.2.21/README.md) for agent permissions and the
[retirement ledger](../0.2.6/README.md#retained-compatibility) for earlier
retirements.

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tracked-removal.test.mjs`.
