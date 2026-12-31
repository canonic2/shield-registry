# canonic/gate 0.4.2

Requires Shield `>=0.87.0, <1.0.0`. Reviewed against Gate 0.47.0.

- Hidden internal commands `gate guard`, `gate mcp __worker` and
  `gate mcp __publish-installation` now ask for review instead of falling
  through to `unlisted`, while keeping built-in help (`--help` / `-h`) Allow.
- `gate branch --delete` and `gate branch -d` / `--delete` combined with
  `-f` / `--force` on a `--remote` now follow `remote_branch_deletion` and
  always ask before force-deleting `main` or `master`, matching `gate branch -D`.
- Leading `-C` now checks write roots alongside `--project` on CLI write rules
  (including `gate rm --cached`), and `setup`, `discard`, `merge`, `rebase`,
  `branch fast-forward`, `cherry-pick` and `branch -d/-D/--delete` enforce
  writable working-directory preconditions.
- `gate setup --agent hub` and MCP `setup` ask on `--scope user` / `scope: "user"`
  or `--remove` / `remove: true`. (Tightened from Allow in 0.4.1 because
  `--scope user` writes `$HOME/.hub/mcp/gate.yml` outside approved project
  folders; use `--scope project` / `scope: "project"` for project-scoped setup,
  which stays Allow.)
- Mutating MCP tools (`merge`, `rebase`, `cherry_pick`, `branch_fast_forward`,
  `setup`) check `/project` against approved write folders (preserving verified
  main checkout for `rebase` and fast-forward `merge`).
- Explicit CLI rules cover `gate cherry-pick`, and CLI/MCP input-file checks
  now exclude `.env` and `.mcp.json`.

## Retirement status

The retained legacy forms below were first verified absent in published Gate
0.39.0, with eight subsequent published feature releases through 0.47.0
(0.40.0, 0.41.0, 0.42.0, 0.43.0, 0.44.0, 0.45.0, 0.46.0, 0.47.0; patches
excluded; eligible since 0.42.0). They remain retained for compatibility with
older Gate installations:

- MCP `gate_docs_list`, `gate_docs_read`, `gate_docs_search` (replaced by
  `docs_list`, `docs_read`, `docs_search`).
- CLI `gate relocate`, `gate worktree repair`, MCP `worktree_repair`,
  `.gate/tasks/` worktree paths, legacy `box` agent references, and MCP
  `dry_run` rules (replaced by `*_preview` tools).

Shield publishes the Codex executable prefixes `["gate"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Everything else carries forward from [0.4.1](../0.4.1/README.md).

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-interface-hardening.test.mjs`.
