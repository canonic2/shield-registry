# Shield Registry

[![Validate and publish](https://github.com/canonic2/shield-registry/actions/workflows/publish.yml/badge.svg?branch=main)](https://github.com/canonic2/shield-registry/actions/workflows/publish.yml)

**Reviewed permissions for the tools you use.**

This is Shield's main registry of signed, versioned permission packs. A pack
defines which CLI commands and MCP tools are allowed, need approval, or are
denied, with settings that adapt it to a project. Each release includes its
policy, independent decision fixtures, coverage guide and license. Current
releases are in pack format 2, which Shield 0.87.0 and later read.

[Browse the registry](https://canonic2.github.io/shield-registry/) ·
[Documentation](docs/README.md) · [Contribute](CONTRIBUTING.md) ·
[Get help](SUPPORT.md) · [Security](SECURITY.md)

## Start with a pack

With a compatible [Shield client](https://github.com/canonic2/canonic/tree/main/packages/shield)
installed and your project initialized:

```sh
shield pack search git
shield pack info main/git
shield pack add main/git
```

Inspect the coverage and proposed permissions before confirming. `main` is the
built-in registry source; no separate registry setup is needed. A pack supplies
permissions, not the underlying tool or its interception integration.

Add Baseline for everyday shell and file operations:

```sh
shield pack add main/baseline
```

An unversioned addition selects the latest stable release. You can pin an exact
release with `shield pack add main/git@0.14.1`. Publishing a newer
pack does not change installed project policy; updates require review. See
[discovery and updates](docs/command-discovery.md).

## Available packs

This table lists the latest published release of each pack. The signed
[catalog](public/catalog.json) and its authenticated history record all published versions;
[release.json](release.json) selects releases for publication and can include
pending candidates. Older artifacts remain available for pinned installations.

| Pack | Latest version | Coverage |
| --- | --- | --- |
| [canonic/serena](packs/canonic/serena/0.2.0/README.md) | 0.2.0 | All Serena CLI and local MCP operations allowed, with native tool permissions; Codex CLI handoff |
| [canonic/graphify](packs/canonic/graphify/0.2.0/README.md) | 0.2.0 | All Graphify CLI and local MCP operations allowed, with native tool permissions; Codex CLI handoff |
| [canonic/repomix](packs/canonic/repomix/0.2.0/README.md) | 0.2.0 | All Repomix CLI and local MCP operations allowed, with native tool permissions; Codex CLI handoff |
| [canonic/codegraphcontext](packs/canonic/codegraphcontext/0.2.0/README.md) | 0.2.0 | All CodeGraphContext CLI and local MCP operations allowed, with native tool permissions; Codex CLI handoff |
| [canonic/aws](packs/canonic/aws/0.4.2/README.md) | 0.4.2 | AWS CLI and MCP operations, optional required, allowed, blocked and read-only profile lists and region restrictions, reviewed credential and endpoint overrides, and a Codex executable prefix for `aws`. Resource changes ask by default. Reads of records, logs, single S3 objects and selected ECS task metadata are allowed by default |
| [canonic/baseline](packs/canonic/baseline/0.21.33/README.md) | 0.21.33 | Everyday shell commands, approved paths, `bash --version`/`zsh --version`, existing `sh`/`bash`/`zsh` scripts in approved write folders (`trust_execution`, Shield 0.98.0), literal inline `ruby -e`, `perl -e`/`-E` and `bun -e`/`-p` via `inline_code` (`trust_inline_code`, Shield 0.98.0), folder copies (including multi-source `cp -R` from approved read-only roots) and `mkdir` modes inside them, `awk` comparisons, regexes/strings including `>>` conflict markers and bare `getline`, `sed` blocks, `a\`/`i\`/`c\` text edits, multiline replacements, `,`/`@`/`:` substitution delimiters, `-i.bak` backups and Perl substitutions, every `stat` option, unparsed print-only programs allowed, review for setting the clock, parse-only shell syntax checks, jq guidance, `jq -f` and verified jq data-file reads, `pgrep` selectors and `-l`/`-lx`/`-xq`, non-secret `printenv` lookups, scoped `grep -C NUM` (keeping recursive grep and unverified wildcards free of context denials), `env` with many assignments, `cd` guidance, GNU `ls` options, `find` reference-file checks, listings through links and `-delete` in approved folders, tar archives including `--file` and listings in pipelines, gzip to standard output, checked temporary-file templates, `sort -o` into approved folders, macOS `signing_metadata` and `provisioning_profiles` settings, loopback fetches, web searches, Shield 0.97.0 CLI and MCP workflows including read-only status, listing, draft/compare and preview commands and Codex patch preparation, approval for Shield policy edits, and Codex executable prefixes for `curl`, `env`, `shield` and tar tools |
| [canonic/box](packs/canonic/box/0.3.0/README.md) | 0.3.0 | Workspaces, current setup and documentation tools, read-only previews, paginated inspection, exact current-checkout MCP selection, execution, retained recovery and resource-deleting workspace removal; Codex CLI handoff |
| [canonic/docker](packs/canonic/docker/0.4.0/README.md) | 0.4.0 | Local Docker and Compose, with bounded execution trust on selected daemons; requires Shield 0.88.0; Codex CLI handoff; settings for image pushes and volume removal |
| [canonic/gate](packs/canonic/gate/0.4.3/README.md) | 0.4.3 | Repository and worktree workflows reviewed against Gate 0.47.0, leading `-C` and mutating MCP write-root checks, main-checkout reads, tracked removal (`gate rm` review and index-only `--cached` allowance), `branch --delete`/`-f` and hidden internal command reviews, policy files checked against approved paths, everyday commits, amends and pushes, local merge, rebase, fast-forward and cherry-pick recovery, removal of several worktrees with every folder checked, optional review of leased force pushes (including CLI `--destination` and MCP `destination_branch` with remote and target validation), remote branch deletion and remote changes, shared with Git, verified remote listings, operation previews, `setup --agent hub`, `.env`/`.mcp.json` exclusions, review of `gate update` installs with `--check` and help allowed, one approval for each MCP or CLI operation that publishes, loses data, switches an entry, accepts policy or writes agent approvals, project refusals that name the next step, support for the default per-user Gate installation, opt-in Codex host access for `gate status` and `gate diff`, a Codex executable prefix for `gate`, and native permissions for every Gate MCP tool in Claude Code and Codex |
| [canonic/git](packs/canonic/git/0.15.3/README.md) | 0.15.3 | Everyday local commands, built-in help, optional review of force pushes, remote branch deletion, remote changes, hook bypass and verified local `git fast-export \| git fast-import` pipelines (Shield 0.98.0), verified linked-worktree Git files as `--git-dir`, discarding local work in approved writable folders, network reads, rebase, amends, pushes, merge previews, repository selectors in approved folders, approved archive paths, no-index diffs, summaries (`--stat`, `--numstat`, `--name-only`) and whitespace checks for approved files, and a Codex executable prefix for `git` |
| [canonic/github](packs/canonic/github/0.11.35/README.md) | 0.11.35 | GitHub CLI and MCP with Codex prefixes, including the executable prefix `gh`, commands and API reads (including `--allow-escape-sequences` in any position) allowed by default with review of API writes, credentials and extensions, scoped `gh api` `blocked_by` issue dependency `POST`/`DELETE` writes, dash-leading PR and issue text, scoped search with grouped operators, balanced double-quoted phrases (standalone and inside parenthesized Boolean groups) and `gh api search/*`, inline GraphQL guidance, `actionlint -stdin-filename`, labels and issue transfers, optional review for unlisted reads, merges, pull request reviews, releases and starting workflow runs, release and workflow artifact downloads into approved folders without a required repository list, reviewed mutations, output expression checks (ignoring `env`/`include`/`import` in jq string literals and dot-prefixed fields while reviewing expressions and interpolation), and optional repository boundaries matched in any letter case. Includes Codex CLI handoff |
| [canonic/hub](packs/canonic/hub/0.3.1/README.md) | 0.3.1 | Workspaces, tasks, leading `-w` placement guidance, optional review of workspace removal and public route changes, offline lint inspection, agent trace reads and retention, run report analysis and export with checks on the project, configuration, baseline and output paths, the stdio relay for Hub-held MCP logins, managed agents started in a Shield mode and followed through their milestones, agent terminal reads, interrupts and answers, foreground and background agent runs with relayed approvals, agent delegation without anyone present, Compose recipes, `process exec --config` path checks and container recreation, review of `hub update` installs with `--check` and help allowed, review of checkout hook approval, development secret grant previews, reviewed MCP publication, agent-scoped MCP catalogs, opt-in Codex host access for workspace and task inspection, opt-in Codex prefixes for named Hub CLI commands, a Codex executable prefix for `hub`, and native Allow permissions for every Hub MCP tool in Claude Code and Codex |
| [canonic/node](packs/canonic/node/0.8.4/README.md) | 0.8.4 | JavaScript ecosystem, dependency audits, relative and absolute project scripts with checked paths and a clean startup environment, scripts in approved write folders, literal `node -e`/`-p`/`--eval`/`--print` via `inline_code` (`trust_inline_code`, Shield 0.98.0), browser QA, package-folder and code/configuration path checks (including verified session-temp `--config` files), Yarn workspace scripts, pnpm/Yarn `run` script arguments containing `g` (such as `-only-testing:...`), Commitlint in a selected folder, Oxfmt previews from standard input, quoted ESLint patterns below a project folder, Knip's own reporters, registry metadata, offline npm package previews, option-only npm, yarn and pnpm installs (including `--package-lock-only` and trailing `--filter`/`-F` on pnpm), pnpm `verifyDepsBeforeRun=false` scripts and `--pm-on-fail=ignore\|warn\|error`, cross-manager `--version` and `--help`, versioned Corepack package managers, approval for unlisted package-manager commands, a Codex executable prefix for `node`, optional review of project tests, separate Codex host access settings, and settings for inline code, packages, publishing and browser runs |
| [canonic/rust](packs/canonic/rust/0.3.2/README.md) | 0.3.2 | Cargo and Nextest workflows, review of Cargo build outputs with one session grant for repeated runs, `--workspace`, `--bin`, and non-path Cargo/Nextest option declarations (supporting >255-byte `-E` filters) in Cargo fallback rules, `rustfmt --help=<topic>`, stdout `--print-config`, and `--config skip_children=true`, read-only Nextest version, help and config-version queries, registry metadata reads including explicit `--registry crates-io`, compiler identity queries, bounded Nextest backtrace settings, explicit argument paths, reviewed local executable lists and Codex executable prefixes for `cargo` and `~/.cargo/bin/cargo`; Codex CLI handoff; settings for installing tools and publishing |
| [canonic/testrun](packs/canonic/testrun/0.3.3/README.md) | 0.3.3 | Testrun CLI and MCP reviewed against Testrun 0.32.0, including per-user installs, with host-file and config/root checks for apps, fixtures, profiles, `connect`, `suite_run`, `snapshot_accept`, terminal recordings for `snapshot render`, uploads, screenshot output and setup's project folder, `--help` value-option hardening, review for `testrun update` while allowing `--check` and help, optional review of program connections and input, suite runs and snapshot updates, review for goal saves, opt-in Codex host access for browser lifecycle and observation, a Codex executable prefix for `testrun`, and native Allow permissions for every Testrun MCP tool in Claude Code and Codex. Includes Codex CLI handoff |
| [canonic/workbench](packs/canonic/workbench/0.5.3/README.md) | 0.5.3 | Workbench CLI and verified MCP connections reviewed against Workbench 0.32.0, including standalone release paths, approved-path checks for project, capture, image and runtime archive files, `--save` screenshot guidance, review for `workbench update` (`--check` and help allowed), `workbench setup` that changes agents or their tool permissions, `manager run --private` and `mcp __worker`, opt-in Codex host access for page rendering and capture, native Allow permissions for every Workbench MCP tool in Claude Code and Codex, and a Codex executable prefix for `workbench`; Codex CLI handoff |
| [canonic/1password](packs/canonic/1password/0.2.0/README.md) | 0.2.0 | Accounts, vaults and items, with reviewed secrets, subprocesses, sharing, mutations and connection overrides; Codex CLI handoff |
| [canonic/android](packs/canonic/android/0.3.0/README.md) | 0.3.0 | Android devices, emulators, SDK tooling, signing and application packages, with the ADB and emulator commands of an app test loop and an `app_packages` setting for app resets; Codex CLI handoff; emulators and SDK tooling allowed by default, with settings for physical devices and SDK packages |
| [canonic/ansible](packs/canonic/ansible/0.4.1/README.md) | 0.4.1 | Nine Ansible CLIs allowed by default, with paths checked; ad-hoc modules, console, pull and Vault plaintext ask; exact `--ssh-extra-args` host-verification option on playbooks; Codex CLI handoff; settings for playbook runs, which ask by default, and for Galaxy installs and publishing |
| [canonic/apple](packs/canonic/apple/0.3.2/README.md) | 0.3.2 | Xcode, Swift, CocoaPods, simulators, devices, `xcrun clang -fsyntax-only` syntax checks, read-only `codesign --verify`/`--display` with `--verbose=N`, signing and submission, with routine device logging, simulator app loops, investigation reads and shared `signing_metadata` and `provisioning_profiles` settings; Codex CLI handoff; builds, tests and simulators allowed by default, with settings for devices, uploads and packages |
| [canonic/aws-cdk-sam](packs/canonic/aws-cdk-sam/0.3.0/README.md) | 0.3.0 | AWS CDK and SAM development, infrastructure, deployment and credentials; Codex CLI handoff; local work allowed by default, with a setting for deploys that asks by default |
| [canonic/bun](packs/canonic/bun/0.3.1/README.md) | 0.3.1 | Bun runtime, literal `bun -e`/`-p`/`--eval`/`--print` via `inline_code` (`trust_inline_code`, Shield 0.98.0), package management, builds, tests and bunx launchers; Codex CLI handoff; allowed by default, with settings for inline code, adding, installing, running and publishing packages |
| [canonic/cloudflare](packs/canonic/cloudflare/0.3.0/README.md) | 0.3.0 | Wrangler, cloudflared and Cloudflare's `cf`/`cloudflare` CLI, including package runners, deployments, storage, secrets, tunnels and Access; Codex CLI handoff; local work allowed by default, with settings for remote changes, which ask by default, and for reading stored data |
| [canonic/doppler](packs/canonic/doppler/0.2.0/README.md) | 0.2.0 | CLI and official MCP, with reviewed secret retrieval, injection, edits, tokens and API host overrides; Codex CLI handoff |
| [canonic/go](packs/canonic/go/0.3.0/README.md) | 0.3.0 | Go toolchain, formatting, analysis, tests, coverage and vulnerability tools; Codex CLI handoff; allowed by default, with settings for adding, installing and running packages |
| [canonic/hcloud](packs/canonic/hcloud/0.3.0/README.md) | 0.3.0 | Hetzner Cloud CLI read-only inspection, reviewed mutations and deletions, approved-path checks on file flags, optional context controls, denied token/password exposure and interactive remote access, and a Codex executable prefix for `hcloud`; Codex CLI handoff; a setting for resource changes that asks by default |
| [canonic/java](packs/canonic/java/0.3.0/README.md) | 0.3.0 | JVM/JDK tools, Maven and Gradle, including wrappers, signing and packaging; Codex CLI handoff; builds and tests allowed by default, with settings for publishing and remote Maven plugins |
| [canonic/opensearch-elasticsearch](packs/canonic/opensearch-elasticsearch/0.3.0/README.md) | 0.3.0 | Search clients, nodes, plugins, credentials and cluster/data operations; Codex CLI handoff; settings for changing a cluster, which asks by default, and reading it |
| [canonic/opentofu](packs/canonic/opentofu/0.3.1/README.md) | 0.3.1 | OpenTofu infrastructure, providers, state, plans, resolved relative and absolute `-chdir` in approved write folders, and reviewed mutations; Codex CLI handoff; planning and inspection allowed by default, with a setting for infrastructure changes (ask by default) and `mocked_test_modules` for mocked module tests without cloud credentials |
| [canonic/php](packs/canonic/php/0.3.2/README.md) | 0.3.2 | PHP, Composer, Laravel and ecosystem tests, analysis and formatting, allowed by default with checked project paths, Composer `--working-dir`/`-d` in approved write folders and review for global, publishing, code-loading and production forms; Codex CLI handoff; settings for inline PHP code (`-r`/`--run`/`-B`/`-R`/`-E`), adding packages, Tinker, public sharing and migration rollbacks |
| [canonic/postgresql](packs/canonic/postgresql/0.3.1/README.md) | 0.3.1 | PostgreSQL clients, SQL (including `BEGIN READ ONLY` transactions), approved Unix socket directories in `-h`/`--host`, export/restore, administration and maintenance; Codex CLI handoff; settings for changing databases, which asks by default, and reading them |
| [canonic/prisma](packs/canonic/prisma/0.4.0/README.md) | 0.4.0 | Prisma CLI, package launchers, and database operations; local work in approved folders allowed by default; Codex CLI handoff; a setting for changing databases that asks by default |
| [canonic/python](packs/canonic/python/0.3.2/README.md) | 0.3.2 | Python, package environments, tests, linting, formatting, types (including `python -m basedpyright` and leading harmless interpreter flags before `-m`) and security tools, plus literal `python -c` / `python3 -c` via `inline_code` (`trust_inline_code`, Shield 0.98.0); Codex CLI handoff; allowed by default, with settings for inline code, adding, installing, running and publishing packages |
| [canonic/sqlite](packs/canonic/sqlite/0.3.3/README.md) | 0.3.3 | SQLite shell, SQL, exports, `.backup` and `.read` path guidance, analysis, differences and synchronization; Codex CLI handoff; SQL on project databases allowed by default, with a setting for data changes |
| [canonic/ssh](packs/canonic/ssh/0.3.1/README.md) | 0.3.1 | SSH, SCP, SFTP, rsync (including local `--files-from` lists), keys and agent operations; Codex CLI handoff; local copies allowed by default, with a setting for the hosts agents may copy to and from |
| [canonic/supabase](packs/canonic/supabase/0.3.0/README.md) | 0.3.0 | Local Supabase development allowed by default, and Supabase MCP with opt-in hosted read-only SQL; requires Shield 0.88.0; Codex CLI handoff; settings for resource changes, which ask by default, and for reading logs and data |
| [canonic/terraform](packs/canonic/terraform/0.3.1/README.md) | 0.3.1 | Terraform infrastructure, providers, state, plans, resolved relative and absolute `-chdir` in approved write folders, and reviewed mutations; Codex CLI handoff; planning and inspection allowed by default, with a setting for infrastructure changes (ask by default) and `mocked_test_modules` for mocked module tests without cloud credentials |

GitHub 0.11.3 allows watching a workflow run by numeric ID and formatting run
details with `--jq` or `--template`. Expressions that may read environment
values require review. When repository restrictions are configured, name an
approved repository with `-R`, or pass `gh pr view`, `diff` or `checks` a
github.com pull request URL of an approved repository. List searches take plain
words, filters that narrow the search, and `OR`, `AND` and `NOT` in parentheses,
as in `(crash OR panic) in:title`; `repo:`, `org:` and `user:` are refused. Verified public-only repository searches are also allowed.
Searches without a verified public-only filter ask for approval. With a repository
list configured, every GraphQL query root must name the same listed repository.
Nested fields and related-object reads are unrestricted. `gh api repos/OWNER/REPO`
reads a listed repository itself. `gh release download` writes into approved
writable folders outside `.git`, `.shield` and agent settings. GitHub 0.11.5 requires Shield `>=0.66.0, <1.0.0`
with `graphql-v1`, `graphql-mutations-v1`, `graphql-subtree-v1`, `variable-prefixes-v1`,
`variable-exact-parts-v1` and `variable-list-branches-v1`. Baseline 0.21.4 creates
and lists tar archives of approved paths and asks before extraction. It allows
`ls -T` and `ls -D FORMAT` and `grep` options after the pattern, and requires
Shield 0.66.0. It covers checked IPv6 loopback
fetches and the `command_checks` field on matching Shield MCP connections.
Shield 0.63.0 supports IPv6 shell fetches. Rust 0.2.3 allows routine Nextest
filters, reporting flags and bounded Rust backtrace settings in approved projects
in Loose and Recommended.
Git 0.12.3 accepts explicit `--git-dir` and `--work-tree` paths for `git log`
and `git ls-tree` in Loose and Recommended when the selectors and working
directory resolve inside the project. Strict reviews explicit repository
selection. Git 0.12.4 publishes a Codex prefix for
`git -C .gate/repos/public rebase --onto` from a Gate project root.
Git 0.12.5 decides any command with `--git-dir` naming a repository inside
the working folder, and `--work-tree` naming that folder, as the plain command.
It requires Shield 0.66.1.
Gate 0.2.13 applies the same CLI rules to the default `~/.local/bin/gate`
installation and covers verified remote listings with `gate remote list -r`.
Patch, commit message and CLI pathspec files must be in approved read roots.
Gate 0.2.14 carries the one approval for Gate MCP calls, which no longer ask
themselves: push, discard, forced branch removal, worktree and session
removal, remote changes, rename, sync, migrate apply, entry switches and
setup that writes agent approvals ask, matching the CLI forms that skip
Gate's own prompt. Every `*_preview` tool is Allow, and adding a remote no
longer asks outside Strict.
Gate 0.2.16 allows `merge`, `rebase` and `branch fast-forward` of a local
branch outside Strict, with their previews Allow in every profile.
Docker 0.3.1 uses Shield 0.88.0 execution trust for bounded direct `docker exec`
on explicitly selected trusted contexts. Explicit child Ask and Deny decisions
and env-file path restrictions still apply. Supabase 0.2.1 asks for database
test code execution; remove `test_db_container` from local settings when updating.
Earlier Docker releases and Supabase 0.1.2 to 0.2.0 were withdrawn because
Shield 0.88.0 removed the capabilities they need.
Hub 0.1.20 is reviewed against Hub 0.75.0 and its agent milestone feed. It
allows starting agents in workspace checkouts in every profile, including with
a Shield mode, whose looser forms need the user's confirmation in Shield's
terminal form, and allows following an agent with `agent watch`, `agent wait`
and `agent_wait` in every profile. In Recommended it now allows arbitrary
programs in a workspace and prompts to running agents, so workspace agents can
delegate without anyone present; Strict still asks. It asks before direct calls
to Hub's private workers and keeps coverage for the retired task work status
options. Baseline 0.21.6 allows Shield's
`session_mode_show` and `session_mode_set` on matching connections; a looser
mode changes only after the user accepts Shield's form.
Baseline 0.21.7 allows web searches in Loose and Recommended; Strict asks,
because a query can carry project text.
Testrun 0.2.18 checks browser screenshot output paths against approved write
roots and multipart files against approved read roots. Workbench 0.4.0 covers
the CLI and checks caller-named inputs and outputs. Changes to Workbench agent
registrations, hooks and tool permissions require review. Both packs use
`field-path-arrays-v1` for image or multipart inputs.
Node 0.6.3 allows offline, script-free previews of the current npm package with
a cache inside the project in Loose and Recommended. Strict asks.
Each pack declares its exact required capabilities. Clients refuse packs whose
required capabilities they lack.

## Profiles

Every pack provides **Loose**, **Recommended** and **Strict** profiles. They become
progressively restrictive. Read the selected pack's guide for its operation
table, optional settings and coverage limits; decisions depend on the tool
and its effects.

Unknown requests normally require review. The trusted Testrun and Workbench packs
also allow future operations within their documented scope. Known dangerous command families retain their
restrictions when options are unlisted. Configuration, environment, hooks and
executable identity still need host enforcement. Ask follows the host's approval
or fallback behavior; it does not guarantee a displayed prompt.

## Trust and release format

Shield authenticates the catalog against a pinned signing root, then verifies
expiry, sequence, release identity and artifact digest before acquisition.
Published versions and companion assets are immutable; a release can only be
withdrawn from the catalog, never changed or republished. Installed verified bytes
remain available for offline evaluation.

Catalog v3 supports growing history through authenticated per-pack version trees.
Discovery carries current pack heads; old pins follow bounded history pages.
Clients supporting only flat v1/v2 catalogs cannot acquire from this registry;
upgrade to a v3-capable Shield build. Existing installed packs remain usable offline.

A valid signature establishes publisher authenticity and artifact integrity;
you still need to review whether the permissions fit your project. See
[trust and versioning](docs/trust.md) for the model and its limits.

[Catalog](https://canonic2.github.io/shield-registry/catalog.json) ·
[Signature](https://canonic2.github.io/shield-registry/catalog.sig) ·
[Public key](keys/main.pub) · [Policy schema](schemas/policy.schema.json)

## Contributing

Found a wrong decision or a missing tool? [Open an issue](https://github.com/canonic2/shield-registry/issues/new/choose)
with the operation, pack version, profile and expected behavior. For changes,
start with [CONTRIBUTING.md](CONTRIBUTING.md); it explains source ownership,
independent fixtures and focused verification. Maintainers can use the
[publication guide](docs/maintaining.md).

This repository owns pack policy and registry publication. Shield's evaluator,
CLI and host integrations live in the
[client repository](https://github.com/canonic2/canonic/tree/main/packages/shield).

## License

Registry tooling and packs are licensed under [MIT](LICENSE).
