# Maintain and publish packs

Use this guide to change a permission pack, validate it with Shield, and publish
its signed artifacts. Run commands from the registry root with Node 24+.
For a first contribution, start with [CONTRIBUTING.md](../CONTRIBUTING.md).

## Choose the source

Check Git status and compare the signed `public/catalog.json` with `release.json`.
The catalog records publication; the manifest can contain pending versions.
Reuse a suitable unpublished candidate. A published version, including its guide,
fixtures, license and inventory, must keep its exact bytes.

Current source builders are grouped by capability rather than a release diary:

| Pack | Policy and fixture sources |
| --- | --- |
| Cloudflare | `scripts/cloudflare-policy.mjs`, factual `scripts/cloudflare-inventory.mjs` and independent `scripts/cloudflare-cases.mjs`; regenerate with `node scripts/build-cloudflare-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/cloudflare-pack.test.mjs`. |
| SSH / remote transfer | `scripts/ssh-policy.mjs` and independent `scripts/ssh-cases.mjs`; regenerate with `node scripts/build-ssh-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/ssh-pack.test.mjs`. |
| Ansible | `scripts/ansible-policy.mjs` and independent `scripts/ansible-cases.mjs`; regenerate with `node scripts/build-ansible-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/ansible-pack.test.mjs`. |
| Apple development | `scripts/apple-policy.mjs` and independent `scripts/apple-cases.mjs` cover Xcode, devices/simulators, Swift tooling, CocoaPods and signing in one pack. Regenerate with `node scripts/build-apple-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/apple-pack.test.mjs`. |
| Android development | `scripts/android-policy.mjs` and independent `scripts/android-cases.mjs`; regenerate with `node scripts/build-android-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/android-pack.test.mjs`. |
| Go | `scripts/go-policy.mjs` and independent `scripts/go-cases.mjs`; regenerate with `node scripts/build-go-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/go-pack.test.mjs`. |
| PHP / Composer / Laravel | `scripts/php-policy.mjs` and independent `scripts/php-cases.mjs`; regenerate with `node scripts/build-php-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/php-pack.test.mjs`. |
| Prisma | `scripts/prisma-policy.mjs` and independent `scripts/prisma-cases.mjs`; regenerate with `node scripts/build-prisma-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/prisma-pack.test.mjs`. |
| PostgreSQL | `scripts/postgresql-policy.mjs` and independent `scripts/postgresql-cases.mjs`; regenerate with `node scripts/build-postgresql-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/postgresql-pack.test.mjs`. |
| AWS CDK / SAM | `scripts/aws-cdk-sam-policy.mjs` and independent `scripts/aws-cdk-sam-cases.mjs`; regenerate with `node scripts/build-aws-cdk-sam-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/aws-cdk-sam-pack.test.mjs`. |
| Python | `scripts/python-policy.mjs` and `scripts/python-ecosystem-policy.mjs`, with independent `scripts/python-cases.mjs` and `scripts/python-ecosystem-cases.mjs`, cover the interpreter and ecosystem in one pack. Regenerate with `node scripts/build-python-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/python-pack.test.mjs`. |
| Baseline | `scripts/build-baseline-pgrep.mjs` adds process-listing guidance and locked Shield pack recovery to 0.19.0. Independent expectations are in `scripts/baseline-pgrep-cases.mjs` and `scripts/baseline-shield-cases.mjs`. Regenerate with `node scripts/build-baseline-pgrep.mjs`. Validate decisions, signed retention and the current MCP catalog with `npm test -- --shield /absolute/path/to/shield tests/baseline-pgrep.test.mjs tests/baseline-shield.test.mjs` using Shield 0.56.0. |
| Baseline 0.21.0 | `scripts/build-baseline-sed-expressions.mjs` extends 0.20.0 with literal `sed -e` expressions and checks Shield's pack-filtered MCP inspection. Regenerate with `node scripts/build-baseline-sed-expressions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-sed-expressions.test.mjs tests/baseline-shield.test.mjs` using Shield 0.57.0 or later. |
| Baseline 0.21.1 | `scripts/build-baseline-reader-guidance.mjs` updates fallback guidance for `cat`, `head`, `tail` and `wc`. Regenerate with `node scripts/build-baseline-reader-guidance.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-reader-guidance.test.mjs tests/baseline-shield.test.mjs`. Use Shield 0.60.0 or later to also check loopback curl proxy bypass and the current Codex approval schema. |
| Baseline 0.21.2 | `scripts/build-baseline-interface-address.mjs` adds the macOS `ipconfig getifaddr` query. Independent expectations are in `scripts/baseline-interface-address-cases.mjs`. Regenerate with `node scripts/build-baseline-interface-address.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-interface-address.test.mjs`. Use Shield 0.62.0 or later to verify container grep and, on Unix, checked `find -exec` with the exact pack. |
| Baseline 0.21.3 | `scripts/build-baseline-loopback.mjs` adds IPv6 loopback and current Shield MCP fixtures, and applies `scripts/baseline-effect-policy.mjs` to check reader paths and reserve approval for identifiable effects. Independent expectations include `scripts/baseline-effect-cases.mjs`. Regenerate with `node scripts/build-baseline-loopback.mjs 0.21.3` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-loopback-ipv6.test.mjs tests/baseline-shield.test.mjs`. |
| Baseline 0.21.4 | `scripts/build-baseline-effects.mjs` extends 0.21.3 with effect-checked `tar` archives from `applyArchivePolicy`, digest readers and `ls -T`/`-D` in `scripts/baseline-effect-policy.mjs`, and regenerates `cases.json` with the late `grep` value Shield 0.66 models. Independent expectations are in `scripts/baseline-archive-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-effects.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-effects.test.mjs`. |
| Baseline 0.21.5 | `scripts/build-baseline-cd.mjs` extends 0.21.4 with `navigate-cd`, which allows `cd` into one approved writable folder from an approved writable folder and asks otherwise. Independent expectations are in `scripts/baseline-cd-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-cd.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-cd.test.mjs`. |
| Baseline 0.21.6 | `scripts/build-baseline-session-modes.mjs` extends 0.21.5 with Shield's `session_mode_show` and `session_mode_set` tools on matching connections. Independent expectations are `shieldSessionModeCases` in `scripts/baseline-shield-cases.mjs`. Regenerate with `node scripts/build-baseline-session-modes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-session-modes.test.mjs tests/baseline-shield.test.mjs` using Shield 0.69.0 or later. |
| Baseline 0.21.7 | `scripts/build-baseline-web-search.mjs` extends 0.21.6 with `web-search`, which allows web searches in Loose and Recommended and asks in Strict. Independent expectations are in `scripts/baseline-web-search-cases.mjs`; `cases.json` changes only the two Recommended `grep` reads Shield 0.70.2 allows through the read rule. Regenerate with `node scripts/build-baseline-web-search.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-web-search.test.mjs` using Shield 0.70.2 or later. |
| Baseline 0.21.9 | `scripts/build-baseline-uuidgen.mjs` extends 0.21.8 with `uuidgen` and `uuidgen-header`, which allow uuidgen's output-only forms in every profile; operands and other options stay unclassified. Independent expectations are in `scripts/baseline-uuidgen-cases.mjs`. Regenerate with `node scripts/build-baseline-uuidgen.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-uuidgen.test.mjs`. |
| Baseline 0.21.12 | `scripts/build-baseline-shield-policy-edits.mjs` uses `path-reaches-v1` to review modeled writes and removals of Shield project policy sources. Independent expectations in `scripts/baseline-shield-policy-edit-cases.mjs` include read-only Gate requests. Regenerate with `node scripts/build-baseline-shield-policy-edits.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-shield-policy-edits.test.mjs tests/path-reaches-schema.test.mjs`. |
| Baseline 0.21.13 | `scripts/build-baseline-shell-syntax-check.mjs` extends 0.21.12 with `shell-syntax-check` and `bash-syntax-check-options`, which allow `bash`/`sh`/`zsh -n SCRIPT` in every profile when the one script is inside the read roots and outside credential folders; bash may also take `-o posix` and `-O extglob`. With `-n`, bash 3.2 and 5.3, zsh 5.9 and dash ran neither the script nor `BASH_ENV`, `ENV`, `ZDOTDIR` or login startup files. The operand may not start with `-` or `+`, so `+n` cannot clear noexec and stdin is never the script; `-c`, `-i`, extra operands and other options keep their previous decision. Independent expectations are in `scripts/baseline-shell-syntax-check-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-shell-syntax-check.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-shell-syntax-check.test.mjs`. |
| Baseline 0.21.14 | `scripts/build-baseline-jq-data-files.mjs` allows checked jq data-file bindings and includes Shield 0.78.0 proposal replacement fixtures. Program files, modules, environment access and applying policy replacements still require approval. Independent expectations are in `scripts/baseline-jq-data-file-cases.mjs` and `scripts/baseline-shield-cases.mjs`. Regenerate with `node scripts/build-baseline-jq-data-files.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/baseline-jq-data-files.test.mjs tests/baseline-shield.test.mjs` using Shield 0.78.0 or later. |
| Git | `node scripts/build-git-allow-by-default.mjs 0.12.3` extends the project-scoped repository selectors from `git log` to `git ls-tree`. Independent decisions are in `scripts/git-repository-path-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-repository-paths.test.mjs`. |
| Git archive output | `node scripts/build-git-allow-by-default.mjs 0.12.5` replaces the `archive -o` review with preconditions that check each destination against the write roots, and declares `--git-dir` as a selector and `--work-tree` as `unchanged` directory options. Independent decisions are in `scripts/git-archive-output-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-archive-output.test.mjs`. |
| Git version control | `node scripts/build-git-allow-by-default.mjs 0.13.0` allows `commit --amend`, plain `push` and leased pushes of named branches other than `main` or `master` outside Strict, matching Gate 0.2.15. Independent decisions are in `scripts/git-version-control-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-version-control.test.mjs`. |
| Git diff repository paths | `node scripts/build-git-allow-by-default.mjs 0.13.2` gives `git diff` the in-project `--git-dir`/`--work-tree` check that `log` and `ls-tree` have, with a Git-file review and forbidden `--ext-diff`, `--textconv`, `--output`, `--no-index` and `--contents`. Independent decisions are in `scripts/git-repository-path-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-diff-repository-paths.test.mjs`. |
| Git merge-tree prefix | `node scripts/build-git-allow-by-default.mjs 0.13.5` adds `merge-tree-codex-prefix`, which copies the grammar and decision of `form-73-merge-tree` without its invocation group and exports the Codex prefix `git merge-tree`; decisions don't change. Since Git 2.38 merge-tree writes objects by default, which Codex's sandbox refuses, so Codex asked after Shield allowed it. The command set's general allowance covers other merge-tree forms, so the prefix reaches them too. Independent decisions are in `scripts/git-merge-tree-prefix-cases.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/git-merge-tree-prefix.test.mjs`. |
| Git remote-tracking ref deletion | `node scripts/build-git-allow-by-default.mjs 0.13.4` allows `update-ref --no-deref -d refs/remotes/REMOTE/BRANCH FULL-OID` (either flag order) outside Strict, like `fetch --prune`, and replaces the "May discard uncommitted work" reason on `delete-ref`, `replace-ref-destruction` and `reflog-destruction`. Independent decisions are in `scripts/git-remote-ref-deletion-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-remote-ref-deletion.test.mjs`. |
| Git Gate stash | `node scripts/build-git-allow-by-default.mjs 0.13.3` adds `gate-public-stash-apply`, which exports the Codex prefix `git --git-dir=.gate/repos/public/.git --work-tree=. stash apply` and asks for anything beyond one stash reference and `--index`/`--quiet` from the project root, plus a Git-file review. Independent decisions are in `scripts/git-gate-stash-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-gate-stash.test.mjs`. |
| Git Gate rebase | `node scripts/build-git-allow-by-default.mjs 0.12.4` adds the Codex prefix for `git -C .gate/repos/public rebase --onto`. Independent decisions are in `scripts/git-gate-rebase-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/git-gate-rebase.test.mjs`. |
| Node | `scripts/build-node-ecosystem.mjs` extends frozen 0.5.1 into one JavaScript ecosystem pack. Policy and independent expectations are in `scripts/node-ecosystem-policy.mjs` and `scripts/node-ecosystem-cases.mjs`; Playwright/browser QA uses `scripts/node-playwright-policy.mjs` and `scripts/node-playwright-cases.mjs`. Validate the affected batch with `npm test -- --shield /absolute/path/to/shield tests/node-playwright.test.mjs` and the combined candidate with `tests/node-ecosystem.test.mjs`. Historical builders remain dependencies of their own releases. |
| Node host tests | `scripts/build-node-host-tests.mjs` extends 0.6.0 with the reviewed `host_node_tests` setting and Codex prefix. Regenerate with `node scripts/build-node-host-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-host-tests.test.mjs` using Shield with `project-node-tests-v1`. |
| Node project tests | `scripts/build-node-project-tests.mjs` extends 0.6.1 with separate project test execution and Codex host settings. Regenerate with `node scripts/build-node-project-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-project-tests.test.mjs` using Shield with `trust-execution-v1`. |
| Node package previews | `scripts/build-node-pack-preview.mjs` extends 0.6.2 with offline, script-free npm package previews. Independent decisions live in `scripts/node-pack-preview-cases.mjs`. Regenerate with `node scripts/build-node-pack-preview.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-pack-preview.test.mjs`. |
| Rust 0.2.5 | `scripts/build-rust-review-reasons.mjs` extends 0.2.4 with a reason for each review and routine `cargo info`/`cargo search` registry reads. Expected decisions are in the builder's request table. Regenerate with `node scripts/build-rust-review-reasons.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/rust-review-reasons.test.mjs`. |
| Rust 0.2.8 | `scripts/build-rust-build-output.mjs` extends 0.2.7 with `project-build-output`, which asks before running a relative `target/debug/*` or `target/release/*` binary from an approved writable folder. Independent expectations are in `scripts/rust-build-output-cases.mjs`; symlink and package-folder checks run in a test-owned project. Regenerate with `node scripts/build-rust-build-output.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/rust-build-output.test.mjs`. |
| Rust 0.2.11 | `scripts/build-rust-nextest-inspect.mjs` extends 0.2.10 with read-only `cargo nextest --version`/`--help` and `show-config version` rules for every Cargo route. Independent expectations are in `scripts/rust-nextest-inspect-cases.mjs`. Regenerate with `node scripts/build-rust-nextest-inspect.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/rust-nextest-inspect.test.mjs`. |
| Rust | `scripts/build-rust-nextest.mjs` extends the signed Rust baseline with shared Nextest run grammars and bounded backtrace settings. Expected decisions live in `scripts/rust-nextest-cases.mjs`. Regenerate with `node scripts/build-rust-nextest.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/rust-nextest.test.mjs`. Use a Shield build with `risk-token-exceptions-v1`. Installed Claude/Codex executable discovery acceptance lives in Shield's `adapters/sdk-tests/rust-executable-native.test.mjs`. |
| AWS | `scripts/build-reviewed-profiles.mjs` and `scripts/build-reviewed-profile-cases.mjs` |
| AWS 0.2.2 | `scripts/build-aws-codex-prefix.mjs` extends 0.2.1 with Codex prefixes `aws SERVICE` for every service in the factual `scripts/aws-cli-services.mjs` (aws-cli v2 service models plus the CLI's renamed and added commands), so Codex stops asking for network access on the AWS commands Shield allows. A prefix needs a word after the executable and must start with its rule's literal argument prefix, so the copies `service-help-codex-host-N` of `service-help` match `aws SERVICE help` for 32 services each (Shield refuses 64 alternatives in a prefix position) and export them. They are on by default; `codex_host_aws_cli: disabled` turns them off. No decision changes. Independent expectations are in `scripts/aws-codex-prefix-cases.mjs`; the test compares other AWS forms with 0.2.1. Regenerate with `node scripts/build-aws-codex-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/aws-codex-prefix.test.mjs`. |
| Box, Gate, Testrun | `scripts/build-current-tool-packs.mjs` and `scripts/current-tool-cases.mjs` extend frozen sources; the builder accepts a tool selection. Gate's single-approval decisions are `gateOneApproval`, `requireOneApproval` and `setupApprovalGate` in the builder, its everyday version control is `gateVersionControlIds` with independent fixtures in `scripts/gate-version-control-cases.mjs`, and its checked `merge`, `rebase` and `branch fast-forward` are `gateIntegration` with independent fixtures in `scripts/gate-integration-cases.mjs`; regenerate with `node scripts/build-current-tool-packs.mjs gate` and validate with `npm test -- --shield /absolute/path/to/shield tests/current-tool-packs.test.mjs tests/gate-project-guidance.test.mjs`. Testrun's allow-by-default policy is in `scripts/testrun-trusted-policy.mjs`, its host-file checks in `scripts/testrun-host-paths.mjs` and its independent fixtures in `scripts/testrun-trusted-cases.mjs`. |
| Hub | `scripts/hub-policy.mjs` and independent `scripts/hub-cases.mjs`; regenerate with `node scripts/build-hub-pack.mjs`; select a source build in focused tests with `--hub /absolute/path/to/hub` |
| Hub 0.1.26 | `scripts/build-hub-command-prefixes.mjs` extends 0.1.25 with opt-in Codex CLI prefixes, checked `process exec --all-workspaces` previews, and approval for running a program across workspaces. Independent expectations in `scripts/hub-command-prefix-cases.mjs` include `agent_run` and the retained `agent_run_relay`. Regenerate with `node scripts/build-hub-command-prefixes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/hub-command-prefixes.test.mjs`. |
| Gate 0.2.19 | `scripts/build-gate-config-paths.mjs` checks explicit CLI `--config` and MCP `config` reads against approved roots and protected paths. Independent expectations are in `scripts/gate-config-path-cases.mjs`. Regenerate with `node scripts/build-gate-config-paths.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/gate-config-paths.test.mjs`. |
| GitHub 0.11.9 | `scripts/build-github-actionlint.mjs` extends 0.11.8 with actionlint rules and `repository-job-log`, which allows `--allow-escape-sequences` only on a configured repository's numeric job log endpoint outside Strict. For actionlint, each argv token is matched separately because option grammars cannot declare Go-style single-dash names; operands and separate option values are path-checked. Independent expectations are in `scripts/github-actionlint-cases.mjs` and `scripts/github-job-logs-cases.mjs`; actionlint path checks run in a test-owned project. Regenerate with `node scripts/build-github-actionlint.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-actionlint.test.mjs`. |
| Node 0.6.11 | `scripts/build-node-unlisted-review.mjs` extends 0.6.10 with regular Ask twins of the fallbacks for unlisted package-manager commands: `npm-unlisted-review`, `manager-unlisted-review`, `corepack-npm-npm-unlisted-review` and `corepack-pnpm-manager-unlisted-review`. Fallbacks yield only to regular rules, so Baseline's `shared-review-npm` and `unclassified-argv` fallbacks used to tie with the pack's fallbacks and turn its Ask into Deny. The twins accept any arguments: any narrower grammar ranks with the pack's specific rules and overrides them. So the twins also decide directory-option forms as written, and Shield no longer retries them without the option: Deny becomes Ask with Baseline, and without Baseline a listed form such as `yarn --cwd DIR install` asks where 0.6.10 allowed it; the retained `yarn-cwd-node-yarn-version-*` fixtures change to Ask for that reason. Independent expectations are in `scripts/node-unlisted-review-cases.mjs`; the test also checks them with Baseline and compares listed forms with 0.6.10. Regenerate with `node scripts/build-node-unlisted-review.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-unlisted-review.test.mjs`. |
| Node 0.6.10 | `scripts/build-node-commitlint-cwd.mjs` extends 0.6.9 with `ecosystem-{direct,manager}-commitlint-cwd[-short]`. They allow Commitlint `--cwd`/`-d` with a literal in-project, unprotected folder, only with absolute `--config` and `--edit` paths, checked as in 0.6.5, plus history bounds and display flags. Matching `except_options` exempt these forms from the `-effects` risk tokens, and `-project-0` now forbids the folder options so it never checks paths from the wrong folder. A relative configuration still asks, because Commitlint resolves it against the folder. Independent expectations are in `scripts/node-commitlint-cwd-cases.mjs` and the test's real project layout. Regenerate with `node scripts/build-node-commitlint-cwd.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-commitlint-cwd.test.mjs`. |
| Node 0.6.9 | `scripts/build-node-turbo-preview.mjs` extends 0.6.8 with `turbo-run-{graph,dry,dry-flag}-preview-N` rules for `yarn`/`pnpm turbo run`. They take 1–6 task names in the fixed prefix and no operands, so no word can follow `--graph` as an output file. A bare `--graph` and `--dry`/`--dry=text|json` with a `--cache` value giving `remote:` no access are allowed in Loose and Recommended and ask in Strict. Git filters, other flags and environment that swaps the binary or writes files keep review. Independent expectations are in `scripts/node-turbo-preview-cases.mjs`. Regenerate with `node scripts/build-node-turbo-preview.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-turbo-preview.test.mjs`. |
| Node 0.6.8 | `scripts/build-node-yarn-node-version.mjs` extends 0.6.7 with `yarn-node-version`, which gives `yarn node --version`/`-v` from inside the project the decision of the 0.5.1 `yarn --cwd DIR node --version` rules: Allow in Loose and Recommended, Ask in Strict. Independent expectations are in `scripts/node-yarn-node-version-cases.mjs`. Regenerate with `node scripts/build-node-yarn-node-version.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/node-yarn-node-version.test.mjs`. |
| GitHub 0.11.24 | `scripts/build-github-api-prefix.mjs` extends 0.11.23 by exporting the Codex prefix `gh api` from `repository-rest-read-0`, which allows in every profile with the repository setting, so Codex stops asking for network access on the `gh api` calls Shield allows. Shield can't attach a prefix to `graphql-read-0`, whose GraphQL predicates a prefix can't represent. A Codex prefix is literal, so it covers every `gh api` call; the `gh api` forms Shield asks about are refused in Codex with a one-time approval route. No decision changes. Independent expectations are in `scripts/github-api-prefix-cases.mjs`; the test compares other `gh api` forms with 0.11.23. Regenerate with `node scripts/build-github-api-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-api-prefix.test.mjs`. |
| Workbench 0.4.1, Testrun 0.2.19, Hub 0.1.25, Gate 0.2.18 | `scripts/build-codex-host-access.mjs` gives each pack an opt-in Codex host-access setting, like Docker's `codex_host_docker_version`: `codex_host_workbench_capture` (`workbench page screenshot`/`sheet`/`snapshot`/`console`/`check`/`inspect`/`compare`, `image list`), `codex_host_testrun_browser` (`testrun browser connect`/`disconnect`/`cancel`/`status`/`list`/`doctor`, `observe`), `codex_host_hub_inspection` (`hub workspace list`/`show`, `task show`/`history`, `task step list`/`next`) and `codex_host_gate_status` (`gate status`, `gate diff`). Each exporting rule is an appended copy of an allowing rule, active only with the setting, with literal executables including `~/.local/bin`; no decision changes, and Shield refuses an Ask under a published prefix in Codex. Independent expectations are in `scripts/codex-host-access-cases.mjs`; the test compares every row with the previous version and checks the per-user installs. Regenerate with `node scripts/build-codex-host-access.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/codex-host-access.test.mjs`. |
| GitHub 0.11.23 | `scripts/build-github-codex-prefixes.mjs` extends 0.11.22 with Codex prefixes for the `gh` commands Shield allows in Recommended that need the network, so Codex stops asking for network access after Shield allowed them. Reads and `release download` export from their own rules (`prefixes`); writes to GitHub export from copies active only with the repository setting (`scopedCopies`), like `issue-comment`. Codex runs any command under a prefix outside its sandbox and Shield refuses an Ask there instead of letting Codex prompt, so `gh api` exports none; `excluded` gives each remaining allowing rule's reason, and the test fails for an allowing rule that is in neither list. No decision changes. Independent expectations are in `scripts/github-codex-prefix-cases.mjs`; the test also compares nearby forms with 0.11.22. Regenerate with `node scripts/build-github-codex-prefixes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-codex-prefixes.test.mjs`. |
| GitHub 0.11.22 | `scripts/build-github-run-download-all.mjs` supports extracting all artifacts from one numbered run in a listed repository, into an explicit approved destination or an approved writable subfolder used as the working directory. Every profile asks before extraction. Independent expectations are in `scripts/github-run-download-all-cases.mjs`. Regenerate with `node scripts/build-github-run-download-all.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-run-download-all.test.mjs`. |
| GitHub 0.11.21 | `scripts/build-github-delete-label-reason.mjs` extends 0.11.20 by moving the GraphQL `deleteLabel` root field from `graphql-mutation-destructive` into `graphql-mutation-delete-label`. The new rule has the same selection grammar and decisions, and a reason that names the label deletion. Mixed operations still take the strictest matching rule, so no decision changes. Independent expectations are in `scripts/github-delete-label-reason-cases.mjs`. Regenerate with `node scripts/build-github-delete-label-reason.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-delete-label-reason.test.mjs`. |
| GitHub 0.11.20 | `scripts/build-github-search-qualifiers.mjs` extends 0.11.19 so the `cli-scope` list branch accepts a reviewed list of qualifiers that only filter the listed repository (`label:`, `in:`, `is:`, `state:`, `author:`, `assignee:` and others, optionally negated) beside plain words, and keeps refusing `repo:`, `org:`, `user:`, `owner:`, unknown or capitalized names and quoted values. Independent expectations are in `scripts/github-search-qualifier-cases.mjs`. Regenerate with `node scripts/build-github-search-qualifiers.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-search-qualifiers.test.mjs`. |
| GitHub 0.11.19 | `scripts/build-github-search-words.mjs` extends 0.11.18 so the `cli-scope` list branch accepts lowercase `not` and `and` in `--search`/`-S` and refuses only uppercase `AND`/`NOT` and `or` in any case, and updates the scope guidance to match. Independent expectations are in `scripts/github-search-word-cases.mjs`. Regenerate with `node scripts/build-github-search-words.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-search-words.test.mjs`. |
| GitHub 0.11.18 | `scripts/build-github-view-expressions.mjs` extends 0.11.17 by declaring `-q`, `--jq`, `-t` and `--template` in the `cli-view-scope` option branches, so output expressions on scoped `issue`/`pr` views and `pr diff`/`checks` are parsed as option values instead of being checked as repository selectors. Independent expectations are in `scripts/github-view-expression-cases.mjs`. Regenerate with `node scripts/build-github-view-expressions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-view-expressions.test.mjs`. |
| GitHub 0.11.17 | `scripts/build-github-issue-comment-prefix.mjs` extends 0.11.16 with `issue-comment`, a copy of `issue-pr-change` for `gh issue comment` that is active only with the repository setting and exports the Codex prefix `['gh', 'issue', 'comment']` where it allows. Independent expectations, including where the rule applies, are in `scripts/github-issue-comment-prefix-cases.mjs`. Regenerate with `node scripts/build-github-issue-comment-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-issue-comment-prefix.test.mjs`. |
| GitHub 0.11.16 | `scripts/build-github-rest-write-reasons.mjs` extends 0.11.15 with `repository-pull-review-submit` and `repository-branch-delete`, which keep REST review submissions and branch deletions in listed repositories at Ask in every profile with reasons that name their effects instead of the generic `review-api` reason. Independent expectations, including the rule whose reason applies, are in `scripts/github-rest-write-reason-cases.mjs`. Regenerate with `node scripts/build-github-rest-write-reasons.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/github-rest-write-reasons.test.mjs`. |
| GitHub | `scripts/build-github-graphql-pack.mjs` and `scripts/build-github-graphql-cases.mjs` |
| Workbench | `scripts/workbench-policy.mjs` and independent `scripts/workbench-cases.mjs`; regenerate with `node scripts/build-workbench-pack.mjs`. Image path checks require Shield 0.55.0 with `field-path-arrays-v1`. Validate with `npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench tests/workbench-pack.test.mjs`. |
| Workbench 0.4.2 | `scripts/build-workbench-claude-mcp.mjs` adds an exact Claude Allow for `image_edit` and retains the 0.4.1 policy and fixtures. Regenerate with `node scripts/build-workbench-claude-mcp.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/workbench-claude-mcp.test.mjs`. Use a Shield build with `claude-mcp-permissions-v1`. Set the minimum engine version to the first release with that capability before publishing. |
| Docker | `scripts/docker-policy.mjs` and independent `scripts/docker-cases.mjs`. Regenerate with `node scripts/build-docker-pack.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/docker-pack.test.mjs`. |
| Java / JVM, Maven and Gradle | `scripts/java-policy.mjs` and independent `scripts/java-cases.mjs`; regenerate with `node scripts/build-java-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/java-pack.test.mjs`. |
| Bun | `scripts/bun-policy.mjs` and independent `scripts/bun-cases.mjs`; regenerate with `node scripts/build-bun-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/bun-pack.test.mjs`. |
| SQLite | `scripts/sqlite-policy.mjs` and independent `scripts/sqlite-cases.mjs`; regenerate with `node scripts/build-sqlite-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/sqlite-pack.test.mjs`. |
| OpenSearch / Elasticsearch | `scripts/search-policy.mjs` and independent `scripts/search-cases.mjs`; regenerate with `node scripts/build-search-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/search-pack.test.mjs`. |
| Doppler | `scripts/doppler-policy.mjs`, the reviewed MCP inventory in `scripts/doppler-mcp.mjs` and independent `scripts/doppler-cases.mjs`; regenerate with `node scripts/build-doppler-pack.mjs` |
| 1Password | `scripts/onepassword-policy.mjs` and independent `scripts/onepassword-cases.mjs`; regenerate with `node scripts/build-onepassword-pack.mjs` |
| Supabase | `scripts/supabase-policy.mjs` and independent `scripts/supabase-cases.mjs`. Regenerate with `node scripts/build-supabase-pack.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/supabase-pack.test.mjs tests/supabase-test-db.test.mjs`. The pgTAP suite uses a simulated local Unix Docker API and requires a Shield fixture runner with `test-pack --request-path`. The `tests/helpers/supabase-read-only-postgres.sql` fixture verifies read-only transaction behavior with `psql -X --file tests/helpers/supabase-read-only-postgres.sql` as the administrator of a disposable, empty PostgreSQL database. Hosted Supabase requires a separate check. |
| Terraform, OpenTofu | `scripts/iac-policy.mjs` and independent `scripts/iac-cases.mjs`; regenerate both with `node scripts/build-iac-packs.mjs`, or pass `terraform` or `opentofu` to select one. Validate with `npm test -- --shield /absolute/path/to/shield tests/iac-packs.test.mjs`. |

Read each builder's imports and destination before running it. Shared builders
may generate several packs. Historical builders remain dependencies and
reproducibility evidence; running all generators is not a release prerequisite.
Prefer extending an applicable maintained builder with explicit destinations
over adding a script for each patch release.

With Shield 0.61.0 or later, the Baseline tests also check both approval ID forms
in the Claude and Codex MCP catalogs and preserve Ask for those forms in every
profile.

For example, regenerate only the current Box candidate with:

```sh
node scripts/build-current-tool-packs.mjs box
```

GitHub policy and fixtures have separate entry points:

```sh
node scripts/build-github-graphql-pack.mjs
node scripts/build-github-graphql-cases.mjs
```

These generate GitHub 0.11.4 with repository-scoped workflow watching, structured
workflow output formatting, pull request URLs of listed repositories, plain
search words in scoped list searches, scoped label and release reads, output
expressions checked as option values, and public repository search permissions. The pack
requires `graphql-subtree-v1` and `variable-list-branches-v1`. Use a compatible
Shield binary for validation. A version argument reproduces the corresponding
published version.

Shield recognizes reviewed Docker artifacts by digest for container reads and
trusted exec. To preserve those features in a Docker successor, add its
generated `pack.yml` digest to Shield's `src/policy/docker.rs`, set the pack's
minimum client version accordingly, and validate with a build that includes
the digest.

Expected decisions are independent of policy constructors. Do not copy evaluator
output into fixtures. Compare the tool's actual CLI/MCP interfaces, side effects,
argument boundaries, launch criteria and restrictions across all profiles.

Each fixture file contains at most 1,024 cases and fits the 1 MiB artifact limit.
Larger current-tool suites are generated as `cases.json`, `cases-2.json`, and
consecutive numbered files, with at most 64 files per release. The generator
preserves every case and its order. Source checks and the release builder validate
each fixture file through the schema and Shield. With Shield 0.79 or later, the
release builder and tests using the shared fixture runner evaluate up to 16 files
at a time for the same pack, companion packs and working directory. Older Shield
versions evaluate one file per invocation. Every fixture file is published and
retained byte-for-byte on later releases. A failure in any file prevents signing
and publication. To reproduce a decision, use Shield's
`__internal test-pack --pack PACK --cases FILE` entry point. Repeat `--cases`
to replay a batch with Shield 0.79 or later.

## Source contract

Packs are declarative data. The current `schema_version: 1` contract requires
`kind: pack`, explicit conditions, scalar or profile decisions, and an exact
capability inventory. Shield is the only program named in `engines`.
Shield 0.x packs use a compatible minimum version with `<1.0.0` as the ceiling.

The authoring schema supports variables, setup questions, conditional rules,
preconditions, templates, fixture variables and GraphQL predicates. Rust resolves
bindings before compilation. Custom documents keep their literal-only contract.
Regenerate the schema after changing its source:

```sh
node scripts/build-policy-schema.mjs
```

Structural checks do not establish Rust regex validity, resolved capabilities,
argument relationships, path semantics or resource bounds. Production Shield
admission and fixture decisions remain required. Historical schemas are retained
for inspecting frozen documents, not authoring new policy.

## Validate

Pack builders, policy and case sources live in `scripts/`, with Python test
drivers in `scripts/test-support/`. The regular test suite lives in `tests/`,
the native suite in `tests/native/`, and test fixtures in `tests/helpers/`.
Published guides that pass a `scripts/*.test.mjs` path to `npm test` still
work. The two Node test symlinks in `scripts/` keep the literal paths used by
signed Node fixtures available.

Install locked tooling when needed:

```sh
npm ci --ignore-scripts
```

For focused feedback, select the relevant test file:

```sh
npm test -- --shield /absolute/path/to/shield tests/current-tool-packs.test.mjs
npm test -- --shield /absolute/path/to/shield tests/testrun-current-pack.test.mjs
npm test -- --shield /absolute/path/to/shield tests/github-graphql-pack.test.mjs
npm test -- --shield /absolute/path/to/shield tests/supabase-pack.test.mjs
npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench tests/workbench-pack.test.mjs
```

The full suite runs every test file:

```sh
npm test -- --shield /absolute/path/to/shield
```

The release helper runs it before signing when the Shield version differs
from the last full run, when a file outside `scripts/`, `tests/` and `packs/` changes
(such as `schemas/` or `package-lock.json`), when no test covers a changed
path, or with `--full`. Otherwise it runs only the test files a change affects:
those that import a changed script, directly or through other scripts, those
whose scripts name a changed pack and, after a Hub version change, those that
use the Hub executable. Executables are compared by the version they report, so
release with an installed Shield release, such as `~/.local/bin/shield`, rather
than a development build whose behavior can change without a new version.
Changes are counted since
`origin/main`, including untracked files. List the selection with:

```sh
node scripts/test-selection.mjs
```

The suite checks schema admission, reproducibility, inventories, signed retention,
policy decisions and composition using the production evaluator. Historical
incompatible-version skips are acceptable; every pending version must pass its
own complete fixtures. Historical fixture bytes retain their original engine's
expectations. Current-engine tests separately cover modeling changes through
`scripts/baseline-preview.mjs`: sed target evidence and, from Shield 0.33,
trailing ripgrep options and hidden walks in the fixture project. Adaptations
also cover recursive grep's working directory from Shield 0.36, the exact
stable missing-path ripgrep fixture from Shield 0.40, and from Shield 0.70.2
the Recommended `grep` of a verified-absent path and of a folder without `-r`,
which take the read rule's decision. Adaptations match exact
reviewed arguments; published fixture bytes remain unchanged. Outside and
protected missing paths retain independent denial fixtures.

Native hook acceptance is separate. Run it when native integration behavior
changes, with host access for its isolated projects and Unix PTYs:

```sh
npm run test:native -- --shield /absolute/path/to/shield
```

## Publish

AWS, Doppler and 1Password declare CLI credential, configuration and endpoint
overrides in `scripts/build-credential-environment-packs.mjs`. Regenerate with
`node scripts/build-credential-environment-packs.mjs`. Validate their inherited
and independent fixtures with
`npm test -- --shield /absolute/path/to/shield tests/credential-environment-packs.test.mjs`.
The runtime tests select the updated packs on Shield 0.73 or later and retain
the signed versions for source reproduction and older compatible engines.

Run `git status --short --branch --untracked-files=all` to confirm the release
branch, inspect pending paths, and check for unmerged entries. The short format
shows conflicts without printing blob IDs.

Add every pending source path to `release.json.packs` exactly once. Use
`catalog_version: 3` for indexed publication. Retain all
published entries and valid command-discovery associations. Set a valid UTC
`expires_at`. Keep the README's table to one latest published entry per pack;
replace its row rather than appending release history. Put detailed coverage and
compatibility in the versioned guide before signing it.
Keep the README and [documentation index](README.md) focused on current tasks;
release history belongs in Git, the signed catalog and versioned pack guides.

Run one release command for the batch, using one pending reference:

```sh
npm run release -- canonic/PACK@VERSION --key /path/to/private-ed25519.pem --shield /absolute/path/to/shield
```

Replace `PACK` and `VERSION` with the prepared pack. The command processes every
manifest entry, not just that reference. It remembers paths, never key material,
in ignored `.release.local.json`; later invocations can omit those options.
Without a terminal it uses the remembered paths.

When a Hub candidate targets a newer interface than the installed executable,
select the matching build with `--hub /absolute/path/to/hub`. The release helper
checks that executable during preflight, forwards it to the suite's catalog
comparison and remembers the path in `.release.local.json`.

Run the same command with `--preflight` to inspect pending paths and verify the
signing key, Shield executable and live publication without changing files:

```sh
npm run release -- canonic/PACK@VERSION --preflight
```

The helper advances the sequence above the local signed catalog and first
admits every pending pack: its companion files (`README.md`, `LICENSE`, its
fixtures and, for argument rules, `commands.json`), schema validity and its
complete fixtures through Rust. A missing file or failed admission stops the
release before any test runs. It then runs the selected tests and checks the
manifest, schema, and admitted files for changes before signing `public/`
from the validated bytes. Restart the release if any of those inputs changed.
The private key must match `keys/main.pub`. Before making changes, the release
command authenticates the deployed catalog, compares catalog/signature bytes
with local `public/`, and checks each served current pack against its digest.
A pending or mismatched deployment stops preparation before the sequence changes.

Verify the signed output:

```sh
node scripts/registry-release.mjs check public
```

With publication authorization, add `--publish` to the release command to
finish in the same call:

```sh
npm run release -- canonic/PACK@VERSION --publish
```

Local releases and `npm test` default to one worker per available CPU core.
CI uses one worker for `npm test`. Set `--jobs N` to choose a different limit.
Each worker runs its test files serially and shares schema compilation and
verification of the checked-in signed publication between them. The runner
assigns files to workers by their last recorded duration, longest first, using
the ignored `.test-timings.json`. A file without a recorded duration counts
as a median one.

During a test run, `scripts/shield-replay-cache.mjs` reuses a passing
`__internal test-pack` result when the Shield executable, arguments, file
contents, working directory and environment match. Batched replays also
check the fixture paths because the report identifies files by path. Failures
run again, and other Shield commands pass through. The runner deletes the cache
after the run. Pass `--no-cache` to `npm test` to evaluate every replay.
Native acceptance runs always evaluate every replay.

After signing, it commits every uncommitted path with a message naming each
new pack version, from its source or its signed copy. It refuses uncommitted
paths outside the release's files (`packs/`, `public/`, `scripts/`, `tests/`, `schemas/`,
`docs/`, `release.json`, `README.md` and the npm manifests) before committing
anything; commit other work first, and the release pushes it in the same push.
Don't push `main` separately just before a release. It then pushes local `main`
without force after confirming `origin/main` is its ancestor, waits for the
**Validate and publish registry** run on `main` for that exact commit, and
verifies the live registry, allowing for Pages propagation. If GitHub gives
that run no job within 10 minutes, the release stops and names the command that
starts a new run. No custom GitHub signing secrets are required.

To finish an interrupted publication, run it without a reference. It commits
any remaining signed release files, pushes and confirms the deployment:

```sh
npm run release -- --publish
```

To check the deployment on its own:

```sh
npm run release -- --check-live
```

This checks the reviewed signing root, unexpired catalog, exact local/live
catalog and signature bytes, and every current pack digest. Requests have bounded
timeouts and artifact sizes. Use these CLI entry points for release checks;
importing registry modules in an isolated REPL does not use the checkout's Node
dependency resolution.

## Retention and growth

The README and generated landing page present one latest version per pack.
Replace current guidance in place; avoid release-by-release paragraphs or growing
retained-version lists. The catalog and versioned artifact directories retain
history for exact-version acquisition and authenticated immutability. Source and
`public/` copies are both required by the build and retention checks.

Indexed catalog v3 lists one current head per pack and authenticates each pack's
version tree. `metadata/<sha256>.json` pages contain at most 64 ordered releases
or child references. Historical artifacts and companions remain immutable and
available; historical version count does not consume discovery slots. The
publisher verifies the complete history when retaining releases and renewing
metadata. Each discovery/page document must fit 1 MiB. Pack versions published
by this registry are stable numeric SemVer versions.
Each pack's complete history must fit the client query bounds: 4,096 releases,
128 pages, 8 MiB and depth 16. The builder and publication checker refuse a pack
exceeding these bounds before signing or accepting output. Discovery has an
explicit maximum of 4,096 heads, also within its 1 MiB bound.

Upgrade clients to a build supporting catalog v3 before switching the served
root. Existing flat v1/v2 catalogs remain readable by the new client. Older
clients refuse v3; they can keep evaluating installed verified bytes offline.
The release planner defaults to v2; changing `catalog_version` to 3 is explicit.
Before the first v3 publication, complete this blocking checklist:

- Publish a Shield release containing v3 catalog and history support through its
  normal distribution channels. A local development build does not satisfy this.
- Record the released version and public release URL in the registry publication
  review, and verify that released binary against a signed v3 fixture.
- Only then sign and deploy the v3 root. Stop publication if either prerequisite
  is missing, even when source fixtures and the development build pass.

Explicit v1/v2 publication retains the 64-release limit. Do not prune published
artifacts to fit a limit.

Command-discovery metadata stays bounded by the root document, each pack mapping
to 1–16 unique command basenames. These are authenticated relevance hints, not
permission rules. See [command discovery](command-discovery.md).
