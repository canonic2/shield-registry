# canonic/github 0.11.23

Codex runs a command outside its sandbox without asking when it starts with a
prefix that an allowing Shield rule exports. This release exports prefixes for
the `gh` commands Shield allows in Recommended that need the network, so Codex
no longer asks for network access after Shield allowed one:

- Reads: `gh issue`/`pr`/`run`/`workflow`/`release`/`repo` list and view,
  `gh pr diff`/`checks`, `gh run watch`, `gh project` view, list,
  item-list and field-list, and `gh auth status`.
- `gh release download`, whose destination Shield checks against the
  writable folders.
- With the repository setting only: `gh issue`/`pr` create, comment, edit,
  close and reopen, `gh pr ready` and `gh run rerun`.

Shield writes a prefix only in profiles where its rule allows; Strict exports
only the reads Strict allows. Shield still decides each full command, and no
decision changes. In Codex, a command a prefix covers can't be asked about:
Shield refuses it instead, and the agent can request a one-time approval. For
example, `gh run list --commit SHA` asks in Strict and is refused in Codex
there.

`gh api` exports no prefix, because one would cover every API call, including
those Shield asks about. Help, version and `actionlint` run locally and need
none.

See [0.11.22](../0.11.22/README.md) for other decisions.

Generate with `node scripts/build-github-codex-prefixes.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-codex-prefixes.test.mjs`.
