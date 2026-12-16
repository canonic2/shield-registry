# canonic/gate 0.2.24

Reviewed against Gate 0.41.0. Requires Shield `>=0.82.0, <1.0.0`.

## Select a project with `-C`

Gate 0.41.0 accepts `gate -C <folder>` as the first argument, a shorthand for
`--project <folder>`. Shield decides both forms the same way:

```text
gate -C . status                    # inside the project: the operation's own decision
gate -C /work/other rebase main     # outside the approved roots: asks
```

A folder outside the approved read roots, or a protected folder such as
`.ssh`, asks. A force push to another folder is denied in Strict.

After the operation, `-C` keeps its Gate meaning: `gate commit -C HEAD`
reuses a commit message and `gate switch -C feature main` force-creates a branch.

## Rebase with `--autostash`

Gate 0.41.0 adds `gate rebase --autostash` and the MCP `rebase` tool's
`autostash` argument. Git stashes tracked changes in the project being rebased
and restores them when the rebase ends, so the request decides as the rebase
does: allowed in Loose and Recommended, reviewed in Strict, allowed as a dry run
or `rebase_preview`, and asked when the project is outside the approved roots.

## Discard and remove local work

Operations whose only risk is losing local work in the project are allowed in
Loose and Recommended when the project is inside the approved writable roots:

```text
gate discard --all --untracked               # discard staged and working changes
gate rm src/old.js                           # remove tracked files
gate add --force build                       # stage ignored files
gate branch remove --force old               # delete an unmerged branch
gate session remove s1 --confirm <digest>    # remove an isolated session
gate worktree remove .gate/worktrees/feature -f --confirm <digest>
```

The MCP `discard`, `add` with `force`, `branch_remove` with `force`,
`session_remove` and `worktree_remove` with `discard_changes` or
`remove_branch` decide the same way. `-f` and `--force` on
`worktree remove` are aliases of `--discard-changes` and decide as it does.

They keep their earlier review when the working folder, `--project`, `-C`,
the worktree folder or the MCP `project` is outside the writable roots, in a
protected folder such as `.ssh`, or, for MCP, not an absolute path. A worktree
beside the project, such as `../acme-feature`, is outside it. Strict keeps
its decisions. Remote URL changes and removals, leased pushes to other
projects, agent setup and `gate mcp serve` keep their review.

Other decisions follow [0.2.23](../0.2.23/README.md), including the retained
compatibility names.

Regenerate with `npm run build:pack -- gate`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-short-project.test.mjs`.
