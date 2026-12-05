# Gate permissions 0.2.17

Requires Shield `>=0.60.0, <1.0.0`.

Use the separately named `*_preview` tools to inspect a proposed operation.
Every preview, including fetch and push previews, is Allow in every profile
within approved roots, except the retained worktree branch-cleanup preview
described below. Approved-root and stdio connection boundaries apply. Unknown tool names
keep their fallback.

Bundled CLI `docs list|search|read` and MCP `docs_list|docs_search|docs_read`
are Allow in every profile with opaque `cursor` and `limit`. Gate validates
queries, page names and paging arguments without acquiring host-file access.
The former MCP `offset` and `start_line` forms retain their permissions and
independent fixtures. Their first verified absence is this 2026-11-15 source
checkout (0.26.1); Gate has no published feature release starting retirement.
Removal remains deferred until three subsequent published feature releases.


The MCP `dry_run` argument on `discard`, `rename`,
`sync`, `migrate`, `branch_remove`, `session_remove` and `worktree_remove`
is first verified absent in 0.27.0 on 2026-11-15. Use each tool’s
`*_preview` identity instead. The retained argument forms keep their decisions
except as described under [Older Gate versions](#older-gate-versions). Strict
still denies the retained forms for forced branch deletion, session deletion
and removal with discarded changes. Independent fixtures cover every retained
form across profiles. Gate has no published feature release starting this window.
Retirement requires three subsequent published feature releases.

`gate setup` and the MCP `setup` tool ask in every profile when they write
tool approvals into an agent's own settings, which no agent reviews: calls
without `agents`, with a native agent such as `claude` or `codex`, with
`scope: "user"`, `remove`, `reset_tool_permissions` or the CLI's
`--tool-permissions`. Setup with `no_agents: true` (`--no-agents`) or with
`agents` exactly `["hub"]` or `["box"]` (one `--agent hub` or `--agent box`)
is Allow: it writes no approvals, or `hub setup`/`box setup` reviews the
definition before publishing it. Mixed or repeated agents ask. The CLI dry run,
the retained MCP `dry_run: true` form and `setup_preview` are Allow within
approved roots. Explicit policy files in these previews are checked against
approved read paths.

The CLI `worktree status --runtime` reports readiness and repository entry
bindings. It keeps the same read-only decisions and project boundary as
`worktree status`.

`worktree add --resume PLAN` and MCP `worktree_add` with `resume` identify a
saved plan. Gate checks the plan before continuing, and Shield applies the
same destination and project checks as for ordinary creation.

MCP `status` accepts `details` and `paths` to select report rows within the
worktree. CLI discard and worktree removal previews accept `--details`.
Their MCP previews accept `details: true`. Detail flags keep the operation's
review and path checks.

On Shield and Hub builds with [managed workspace verification](https://github.com/canonic2/canonic/pull/354),
a live Hub-created Gate worktree verified for the calling project counts as an
approved write root. MCP `fetch` can then fetch a named branch from a bound
remote in that worktree. Shield checks the private Hub binding and the live Git
worktree registration. Each Gate operation applies its ordinary profile rules
once the project path passes that check.

An MCP `project` outside the approved roots asks. This includes unregistered,
stale, and unrelated sibling checkouts unless the folder was separately approved.
Run the agent session from that worktree, add the folder as a reviewed access
path, or approve the call. A `project` inside `.git`,
`.shield`, `.aws`, `.ssh`, `.codex` or `.claude` asks with its own
message. Worktrees under `.gate/worktrees` keep the ordinary decision.


All other coverage, supported older interfaces and retirement constraints remain
as described in [0.2.7](../0.2.7/README.md). No coverage is retired.

Gate status supports `--entries-only` and MCP `entries_only: true` to return public
repository navigation entries without inspecting working changes. It remains a
read-only Allow operation in every profile; independent fixtures cover both forms.


Reviewed 2026-11-16 against Gate 0.28.0 source and installed CLI: `push --destination`
and MCP `destination_branch` select a remote branch name, with no host-path
effect. Existing prefix matching and unknown-option skipping cover both CLI
value forms of a plain push without an option allowance. A leased CLI push
has its operands and destination checked, so an option the check does not
declare asks, and Strict refuses it. CLI and MCP publication is
Allow/Allow/Ask in Loose/Recommended/Strict. A leased rewrite is Allow/Allow/Ask
when it names a branch and a destination other than `main` or `master`, and
Ask/Ask/Deny otherwise. Independent fixtures cover both interfaces, exact lease
forms, malformed selection and outside-project guards. A destination changes
only the leased-rewrite decision.


`gate remote list -r acme` reads approved local remote bindings and is Allow
in every profile inside the approved project. The same CLI rules apply to the
default `~/.local/bin/gate` installation, including project checks and push
decisions. For older Shield engines, use the [0.2.11 pack](../0.2.11/README.md).

Gate 0.33.0 exposes `remote set-url`, `remote rename`, and
`remote remove` (alias `rm`). CLI reviews and the three dedicated MCP
preview tools are Allow in all profiles inside approved project roots.
The applying MCP tools and CLI `--confirm` ask in Loose and Recommended
within approved writable roots. Strict denies applying through either
interface.
These commands only edit local repository metadata.
`remote set-url` records the destination for subsequent Git transport.
Reviewing or applying the URL change leaves the destination untouched.


## Everyday version control and one approval per operation

Reviewed against Gate 0.35.0: Gate's MCP tools complete every call without
asking, so Shield decides each operation once. An agent cannot work without
version control, so the everyday operations Gate wraps around Git are Allow in
Loose and Recommended, as the same Git operations are in the Git pack. Strict
reviews them. Operations that lose data, change a bound remote, rewrite
`main` or `master` or write agent approvals ask. The CLI asks in its terminal
unless a statement or digest skips that prompt, so the CLI forms that skip it
take the decisions below and the plain forms are Allow. Each operation is
decided the same way over both interfaces.

| Operation | MCP | CLI | Loose / Recommended / Strict |
| --- | --- | --- | --- |
| Amend the last commit | `commit` with `amend: true` | `commit --amend` | Allow / Allow / Ask |
| Publish | `push` | `push` | Allow / Allow / Ask |
| Leased rewrite of a named branch | `push` with `force_with_lease` and a `branch` and any `destination_branch` other than `main` or `master` | `push REMOTE BRANCH --force-with-lease OID`, with any `--destination` other than `main` or `master` | Allow / Allow / Ask |
| Leased rewrite of main, master or the current branch | `push` with `force_with_lease` and `branch` or `destination_branch` naming `main` or `master`, `branch` `HEAD`, or no `branch` | the same on the CLI, or without both operands | Ask / Ask / Deny |
| Discard changes | `discard` | `discard` | Ask / Ask / Deny |
| Delete unkept branches | `branch_remove` with `force: true` | `branch remove --force` | Ask / Ask / Deny |
| Remove a worktree | `worktree_remove` | `worktree remove --confirm` | Allow / Allow / Ask |
| Remove a dirty worktree | `worktree_remove` with `discard_changes` | `worktree remove --discard-changes` | Ask / Ask / Deny |
| Remove worktree branches | `worktree_remove` with `remove_branch` | `worktree remove --remove-branch` | Ask / Ask / Ask |
| Delete a session | `session_remove` | `session remove --confirm` | Ask / Ask / Deny |
| Change a bound remote | `remote_set_url`, `remote_rename`, `remote_remove` | `remote set-url|rename|remove|rm --confirm` | Ask / Ask / Deny |
| Rename a repository | `rename` | `rename --confirm` | Allow / Allow / Ask |
| Integrate a branch | `merge`, `rebase` and `branch_fast_forward`, including `abort` and `continue` | `merge`, `rebase` and `branch fast-forward`, including `--abort` and `--continue` | Allow / Allow / Ask |
| Accept policy | every `sync`, with or without `digest` | `sync` without `--dry-run` | Allow / Allow / Ask |
| Adopt or restore metadata | `migrate` with `apply` or `recover` | `migrate --apply|--recover` | Allow / Ask / Ask |
| Switch an entry | `session_start`, `session_stop`, `session_resume`, `recover` with `session` | the same with `--external-files-closed` | Allow / Allow / Ask |
| Write agent approvals | `setup` except as below | `setup` except as below | Ask / Ask / Ask |
| Setup reviewed elsewhere | `setup` with `no_agents: true`, or `agents` exactly `["hub"]` or `["box"]` | `setup --no-agents`, or one `--agent hub` or `--agent box` | Allow |

`main` and `master` also match as `heads/main`, `refs/heads/main` and in a
`SOURCE:main` branch. A leased rewrite with a project outside the approved
roots asks, and Strict refuses it. An entry switch is decided the same whatever
`external_files_closed` says: Gate refuses the call without `true`, and with
it the call switches. Interactive CLI switches without `--external-files-closed`,
plain `recover --session`, `session remove` and `worktree remove` plans, and
`remote` changes without `--confirm` are Allow because Gate itself asks or
only reviews.

`merge`, `rebase` and `branch fast-forward` change only the local branch
they name. Before Git runs, Gate refuses an integration that conflicts on or
deletes another repository's file or creates a commit the commit rules refuse,
and it pins the Git options that would run commands or open an editor, so they
are everyday version control, as `git merge` and `git rebase` are in the Git
pack. `abort` drops conflict resolutions still in progress and restores the
branch, which Git's history keeps. Their CLI `--dry-run`, MCP `dry_run: true`
and `merge_preview`, `rebase_preview` and `branch_fast_forward_preview`
change nothing and are Allow in every profile. Every value option, such as
`--message` and `--onto`, is declared, so a value spelled `--dry-run` keeps
the applying decision. Gate releases without these commands refuse them as
unknown.

Every `*_preview` tool is Allow in every profile, including fetch and push
previews and explicit approved projects. Reads, `docs_*`, `add`, `apply`,
`commit`, `fetch`, `switch`, `attach`, `branch_remove` without `force`,
`worktree_add`, `session_promote`, `init`, plain `recover` and `migrate`
planning keep their decisions; `add --force`, which can stage ignored secrets,
still asks outside Loose. `remote_add` and `gate remote add` bind a new name
without changing an existing binding and are Allow / Allow / Ask. Unknown
tools keep the Allow / Allow / Ask fallback. Each `-project` rule takes its
tool's decision; the approved-root, protected-folder and writable-root checks
are unchanged.

Gate's own checks still apply to every approved call: explicit discard
selection, `discard_changes` before losing uncommitted files, `force` before
deleting unkept branches, exact leases, `external_files_closed` for entry
switches, the `sync_preview` digest for a changed `gate.yml`, and refusal when
a plan changes between Gate's preview and application.

### Older Gate versions

This pack also matches installed Gate 0.35.0 and earlier, whose MCP tools asked
through the host's confirmation form for these operations. With those versions
an Ask above adds a second prompt until Gate is updated. No tool names or
arguments were removed, so no coverage is retired; the new `digest` and
`external_files_closed` arguments need no permission entries.

Retained MCP `dry_run: true` forms, first verified absent in 0.27.0, keep
their decisions where they can: `rename` with `dry_run` is now Allow in
every profile, with or without an approved project. A field rule cannot
exclude an absent field, so a retained dry run that also matches an Ask of
equal rank takes that Ask: `branch_remove` with `force` (Ask / Ask / Deny,
was Allow / Allow / Deny), `worktree_remove` (its destination check; Allow /
Ask / Ask, was Allow), and `sync`, `session_remove` or `worktree_remove` with
an explicit `project`. Use the matching `*_preview` tool instead; it is Allow.

With current Gate, `worktree_remove_preview` with `remove_branch: true`
shows the proposed branch cleanup and is Allow in all profiles within approved
read roots. Upgrade older Gate installations before using this pack. Gate
0.33.0 could delete branches during a completed-removal replay even in a dry
run. Use the [0.2.16 pack](../0.2.16/README.md) if you still run Gate 0.33.0.
The CLI asks in all profiles for branch cleanup and Strict denies it with
`--discard-changes`.

Explicit MCP `project` paths for `discard` and `rename` must be inside approved
writable roots; otherwise `discard` asks (Strict denies) and `rename` asks.

Reviewed against Gate 0.35.0. Gate lists verified bindings through
`remote`, `remote list`, and MCP `remote_list`. Use `remote get-url` to
read a bound URL.
Remote listing and every `*_preview` tool, including fetch and push
previews that contact an approved destination without changing refs, are
Allow in every profile within approved roots. File inputs for
patches, commit messages and CLI pathspec lists require an approved read root
and must stay outside protected paths. The CLI accepts `-` to read these inputs
from standard input. Gate 0.35.0 requires absolute file paths in MCP calls. Use
`patch_text` or `message` to pass content inline. Historical tool permissions
remain available for older installations.

Shield asks on `commit -S<key>` because its argument grammar cannot parse an
optional attached value on a short flag while checking file inputs. Use
`--gpg-sign=<key>` for the equivalent form.

Built-in help is Allow in every profile and from any folder: `gate --help`,
`gate help <command>`, and any path of lowercase command words followed by
`--help` or `-h`, such as `gate worktree --help`, including subcommands
this version does not list. `--json` may appear among the words. A help
request carries no option values, files or `--` separator, so it cannot
start the command it describes. Forms with option values keep the command's
own decision, and so can extra words after a listed command where that
command asks.


Regenerate with `node scripts/build-current-tool-packs.mjs gate` and validate
with `npm test -- --shield /absolute/path/to/shield scripts/current-tool-packs.test.mjs`.
