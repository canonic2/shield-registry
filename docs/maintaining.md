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
| Cloudflare | `scripts/cloudflare-policy.mjs`, factual `scripts/cloudflare-inventory.mjs` and independent `scripts/cloudflare-cases.mjs`; regenerate with `node scripts/build-cloudflare-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/cloudflare-pack.test.mjs`. |
| SSH / remote transfer | `scripts/ssh-policy.mjs` and independent `scripts/ssh-cases.mjs`; regenerate with `node scripts/build-ssh-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/ssh-pack.test.mjs`. |
| Ansible | `scripts/ansible-policy.mjs` and independent `scripts/ansible-cases.mjs`; regenerate with `node scripts/build-ansible-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/ansible-pack.test.mjs`. |
| Apple development | `scripts/apple-policy.mjs` and independent `scripts/apple-cases.mjs` cover Xcode, devices/simulators, Swift tooling, CocoaPods and signing in one pack. Regenerate with `node scripts/build-apple-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/apple-pack.test.mjs`. |
| Android development | `scripts/android-policy.mjs` and independent `scripts/android-cases.mjs`; regenerate with `node scripts/build-android-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/android-pack.test.mjs`. |
| Go | `scripts/go-policy.mjs` and independent `scripts/go-cases.mjs`; regenerate with `node scripts/build-go-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/go-pack.test.mjs`. |
| PHP / Composer / Laravel | `scripts/php-policy.mjs` and independent `scripts/php-cases.mjs`; regenerate with `node scripts/build-php-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/php-pack.test.mjs`. |
| Prisma | `scripts/prisma-policy.mjs` and independent `scripts/prisma-cases.mjs`; regenerate with `node scripts/build-prisma-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/prisma-pack.test.mjs`. |
| PostgreSQL | `scripts/postgresql-policy.mjs` and independent `scripts/postgresql-cases.mjs`; regenerate with `node scripts/build-postgresql-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/postgresql-pack.test.mjs`. |
| AWS CDK / SAM | `scripts/aws-cdk-sam-policy.mjs` and independent `scripts/aws-cdk-sam-cases.mjs`; regenerate with `node scripts/build-aws-cdk-sam-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/aws-cdk-sam-pack.test.mjs`. |
| Python | `scripts/python-policy.mjs` and `scripts/python-ecosystem-policy.mjs`, with independent `scripts/python-cases.mjs` and `scripts/python-ecosystem-cases.mjs`, cover the interpreter and ecosystem in one pack. Regenerate with `node scripts/build-python-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/python-pack.test.mjs`. |
| Baseline | `scripts/build-baseline-pgrep.mjs` adds process-listing guidance and locked Shield pack recovery to 0.19.0. Independent expectations are in `scripts/baseline-pgrep-cases.mjs` and `scripts/baseline-shield-cases.mjs`. Regenerate with `node scripts/build-baseline-pgrep.mjs`. Validate decisions, signed retention and the current MCP catalog with `npm test -- --shield /absolute/path/to/shield scripts/baseline-pgrep.test.mjs scripts/baseline-shield.test.mjs` using Shield 0.56.0. |
| Baseline 0.21.0 | `scripts/build-baseline-sed-expressions.mjs` extends 0.20.0 with literal `sed -e` expressions and checks Shield's pack-filtered MCP inspection. Regenerate with `node scripts/build-baseline-sed-expressions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-sed-expressions.test.mjs scripts/baseline-shield.test.mjs` using Shield 0.57.0 or later. |
| Baseline 0.21.1 | `scripts/build-baseline-reader-guidance.mjs` updates fallback guidance for `cat`, `head`, `tail` and `wc`. Regenerate with `node scripts/build-baseline-reader-guidance.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-reader-guidance.test.mjs scripts/baseline-shield.test.mjs`. Use Shield 0.60.0 or later to also check loopback curl proxy bypass and the current Codex approval schema. |
| Baseline 0.21.2 | `scripts/build-baseline-interface-address.mjs` adds the macOS `ipconfig getifaddr` query. Independent expectations are in `scripts/baseline-interface-address-cases.mjs`. Regenerate with `node scripts/build-baseline-interface-address.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-interface-address.test.mjs`. Use Shield 0.62.0 or later to verify container grep and, on Unix, checked `find -exec` with the exact pack. |
| Baseline 0.21.3 | `scripts/build-baseline-loopback.mjs` adds IPv6 loopback and current Shield MCP fixtures, and applies `scripts/baseline-effect-policy.mjs` to check reader paths and reserve approval for identifiable effects. Independent expectations include `scripts/baseline-effect-cases.mjs`. Regenerate with `node scripts/build-baseline-loopback.mjs 0.21.3` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-loopback-ipv6.test.mjs scripts/baseline-shield.test.mjs`. |
| Baseline 0.21.4 | `scripts/build-baseline-effects.mjs` extends 0.21.3 with effect-checked `tar` archives from `applyArchivePolicy`, digest readers and `ls -T`/`-D` in `scripts/baseline-effect-policy.mjs`, and regenerates `cases.json` with the late `grep` value Shield 0.66 models. Independent expectations are in `scripts/baseline-archive-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-effects.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-effects.test.mjs`. |
| Baseline 0.21.5 | `scripts/build-baseline-cd.mjs` extends 0.21.4 with `navigate-cd`, which allows `cd` into one approved writable folder from an approved writable folder and asks otherwise. Independent expectations are in `scripts/baseline-cd-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-cd.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-cd.test.mjs`. |
| Baseline 0.21.6 | `scripts/build-baseline-session-modes.mjs` extends 0.21.5 with Shield's `session_mode_show` and `session_mode_set` tools on matching connections. Independent expectations are `shieldSessionModeCases` in `scripts/baseline-shield-cases.mjs`. Regenerate with `node scripts/build-baseline-session-modes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-session-modes.test.mjs scripts/baseline-shield.test.mjs` using Shield 0.69.0 or later. |
| Baseline 0.21.7 | `scripts/build-baseline-web-search.mjs` extends 0.21.6 with `web-search`, which allows web searches in Loose and Recommended and asks in Strict. Independent expectations are in `scripts/baseline-web-search-cases.mjs`; `cases.json` changes only the two Recommended `grep` reads Shield 0.70.2 allows through the read rule. Regenerate with `node scripts/build-baseline-web-search.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-web-search.test.mjs` using Shield 0.70.2 or later. |
| Baseline 0.21.9 | `scripts/build-baseline-uuidgen.mjs` extends 0.21.8 with `uuidgen` and `uuidgen-header`, which allow uuidgen's output-only forms in every profile; operands and other options stay unclassified. Independent expectations are in `scripts/baseline-uuidgen-cases.mjs`. Regenerate with `node scripts/build-baseline-uuidgen.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-uuidgen.test.mjs`. |
| Baseline 0.21.12 | `scripts/build-baseline-shield-policy-edits.mjs` uses `path-reaches-v1` to review modeled writes and removals of Shield project policy sources. Independent expectations in `scripts/baseline-shield-policy-edit-cases.mjs` include read-only Gate requests. Regenerate with `node scripts/build-baseline-shield-policy-edits.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-shield-policy-edits.test.mjs scripts/path-reaches-schema.test.mjs`. |
| Git | `node scripts/build-git-allow-by-default.mjs 0.12.3` extends the project-scoped repository selectors from `git log` to `git ls-tree`. Independent decisions are in `scripts/git-repository-path-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-repository-paths.test.mjs`. |
| Git archive output | `node scripts/build-git-allow-by-default.mjs 0.12.5` replaces the `archive -o` review with preconditions that check each destination against the write roots, and declares `--git-dir` as a selector and `--work-tree` as `unchanged` directory options. Independent decisions are in `scripts/git-archive-output-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-archive-output.test.mjs`. |
| Git version control | `node scripts/build-git-allow-by-default.mjs 0.13.0` allows `commit --amend`, plain `push` and leased pushes of named branches other than `main` or `master` outside Strict, matching Gate 0.2.15. Independent decisions are in `scripts/git-version-control-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-version-control.test.mjs`. |
| Git Gate rebase | `node scripts/build-git-allow-by-default.mjs 0.12.4` adds the Codex prefix for `git -C .gate/repos/public rebase --onto`. Independent decisions are in `scripts/git-gate-rebase-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-gate-rebase.test.mjs`. |
| Node | `scripts/build-node-ecosystem.mjs` extends frozen 0.5.1 into one JavaScript ecosystem pack. Policy and independent expectations are in `scripts/node-ecosystem-policy.mjs` and `scripts/node-ecosystem-cases.mjs`; Playwright/browser QA uses `scripts/node-playwright-policy.mjs` and `scripts/node-playwright-cases.mjs`. Validate the affected batch with `npm test -- --shield /absolute/path/to/shield scripts/node-playwright.test.mjs` and the combined candidate with `scripts/node-ecosystem.test.mjs`. Historical builders remain dependencies of their own releases. |
| Node host tests | `scripts/build-node-host-tests.mjs` extends 0.6.0 with the reviewed `host_node_tests` setting and Codex prefix. Regenerate with `node scripts/build-node-host-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/node-host-tests.test.mjs` using Shield with `project-node-tests-v1`. |
| Node project tests | `scripts/build-node-project-tests.mjs` extends 0.6.1 with separate project test execution and Codex host settings. Regenerate with `node scripts/build-node-project-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/node-project-tests.test.mjs` using Shield with `trust-execution-v1`. |
| Node package previews | `scripts/build-node-pack-preview.mjs` extends 0.6.2 with offline, script-free npm package previews. Independent decisions live in `scripts/node-pack-preview-cases.mjs`. Regenerate with `node scripts/build-node-pack-preview.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/node-pack-preview.test.mjs`. |
| Rust 0.2.5 | `scripts/build-rust-review-reasons.mjs` extends 0.2.4 with a reason for each review and routine `cargo info`/`cargo search` registry reads. Expected decisions are in the builder's request table. Regenerate with `node scripts/build-rust-review-reasons.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/rust-review-reasons.test.mjs`. |
| Rust 0.2.8 | `scripts/build-rust-build-output.mjs` extends 0.2.7 with `project-build-output`, which asks before running a relative `target/debug/*` or `target/release/*` binary from an approved writable folder. Independent expectations are in `scripts/rust-build-output-cases.mjs`; symlink and package-folder checks run in a test-owned project. Regenerate with `node scripts/build-rust-build-output.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/rust-build-output.test.mjs`. |
| Rust | `scripts/build-rust-nextest.mjs` extends the signed Rust baseline with shared Nextest run grammars and bounded backtrace settings. Expected decisions live in `scripts/rust-nextest-cases.mjs`. Regenerate with `node scripts/build-rust-nextest.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/rust-nextest.test.mjs`. Use a Shield build with `risk-token-exceptions-v1`. Installed Claude/Codex executable discovery acceptance lives in Shield's `adapters/sdk-tests/rust-executable-native.test.mjs`. |
| AWS | `scripts/build-reviewed-profiles.mjs` and `scripts/build-reviewed-profile-cases.mjs` |
| Box, Gate, Testrun | `scripts/build-current-tool-packs.mjs` and `scripts/current-tool-cases.mjs` extend frozen sources; the builder accepts a tool selection. Gate's single-approval decisions are `gateOneApproval`, `requireOneApproval` and `setupApprovalGate` in the builder, its everyday version control is `gateVersionControlIds` with independent fixtures in `scripts/gate-version-control-cases.mjs`, and its checked `merge`, `rebase` and `branch fast-forward` are `gateIntegration` with independent fixtures in `scripts/gate-integration-cases.mjs`; regenerate with `node scripts/build-current-tool-packs.mjs gate` and validate with `npm test -- --shield /absolute/path/to/shield scripts/current-tool-packs.test.mjs scripts/gate-project-guidance.test.mjs`. Testrun's allow-by-default policy is in `scripts/testrun-trusted-policy.mjs`, its host-file checks in `scripts/testrun-host-paths.mjs` and its independent fixtures in `scripts/testrun-trusted-cases.mjs`. |
| Hub | `scripts/hub-policy.mjs` and independent `scripts/hub-cases.mjs`; regenerate with `node scripts/build-hub-pack.mjs`; select a source build in focused tests with `--hub /absolute/path/to/hub` |
| GitHub 0.11.9 | `scripts/build-github-actionlint.mjs` extends 0.11.8 with actionlint rules and `repository-job-log`, which allows `--allow-escape-sequences` only on a configured repository's numeric job log endpoint outside Strict. For actionlint, each argv token is matched separately because option grammars cannot declare Go-style single-dash names; operands and separate option values are path-checked. Independent expectations are in `scripts/github-actionlint-cases.mjs` and `scripts/github-job-logs-cases.mjs`; actionlint path checks run in a test-owned project. Regenerate with `node scripts/build-github-actionlint.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/github-actionlint.test.mjs`. |
| GitHub | `scripts/build-github-graphql-pack.mjs` and `scripts/build-github-graphql-cases.mjs` |
| Workbench | `scripts/workbench-policy.mjs` and independent `scripts/workbench-cases.mjs`; regenerate with `node scripts/build-workbench-pack.mjs`. Image path checks require Shield 0.55.0 with `field-path-arrays-v1`. Validate with `npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench scripts/workbench-pack.test.mjs`. |
| Docker | `scripts/docker-policy.mjs` and independent `scripts/docker-cases.mjs`. Regenerate with `node scripts/build-docker-pack.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/docker-pack.test.mjs`. |
| Java / JVM, Maven and Gradle | `scripts/java-policy.mjs` and independent `scripts/java-cases.mjs`; regenerate with `node scripts/build-java-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/java-pack.test.mjs`. |
| Bun | `scripts/bun-policy.mjs` and independent `scripts/bun-cases.mjs`; regenerate with `node scripts/build-bun-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/bun-pack.test.mjs`. |
| SQLite | `scripts/sqlite-policy.mjs` and independent `scripts/sqlite-cases.mjs`; regenerate with `node scripts/build-sqlite-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/sqlite-pack.test.mjs`. |
| OpenSearch / Elasticsearch | `scripts/search-policy.mjs` and independent `scripts/search-cases.mjs`; regenerate with `node scripts/build-search-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield scripts/search-pack.test.mjs`. |
| Doppler | `scripts/doppler-policy.mjs`, the reviewed MCP inventory in `scripts/doppler-mcp.mjs` and independent `scripts/doppler-cases.mjs`; regenerate with `node scripts/build-doppler-pack.mjs` |
| 1Password | `scripts/onepassword-policy.mjs` and independent `scripts/onepassword-cases.mjs`; regenerate with `node scripts/build-onepassword-pack.mjs` |
| Supabase | `scripts/supabase-policy.mjs` and independent `scripts/supabase-cases.mjs`. Regenerate with `node scripts/build-supabase-pack.mjs` and validate with `npm test -- --shield /absolute/path/to/shield scripts/supabase-pack.test.mjs scripts/supabase-test-db.test.mjs`. The pgTAP suite uses a simulated local Unix Docker API and requires a Shield fixture runner with `test-pack --request-path`. The `scripts/supabase-read-only-postgres.sql` fixture verifies read-only transaction behavior with `psql -X --file scripts/supabase-read-only-postgres.sql` as the administrator of a disposable, empty PostgreSQL database. Hosted Supabase requires a separate check. |
| Terraform, OpenTofu | `scripts/iac-policy.mjs` and independent `scripts/iac-cases.mjs`; regenerate both with `node scripts/build-iac-packs.mjs`, or pass `terraform` or `opentofu` to select one. Validate with `npm test -- --shield /absolute/path/to/shield scripts/iac-packs.test.mjs`. |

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
every file independently through the schema and Shield; every fixture file is
published and retained byte-for-byte on later releases. A failure in any file
prevents signing and publication. To reproduce a decision, pass the corresponding
file to Shield's `__internal test-pack --pack PACK --cases FILE` entry point.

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

Install locked tooling when needed:

```sh
npm ci --ignore-scripts
```

For focused feedback, select the relevant test file:

```sh
npm test -- --shield /absolute/path/to/shield scripts/current-tool-packs.test.mjs
npm test -- --shield /absolute/path/to/shield scripts/testrun-current-pack.test.mjs
npm test -- --shield /absolute/path/to/shield scripts/github-graphql-pack.test.mjs
npm test -- --shield /absolute/path/to/shield scripts/supabase-pack.test.mjs
npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench scripts/workbench-pack.test.mjs
```

The full suite runs every test file:

```sh
npm test -- --shield /absolute/path/to/shield
```

The release helper runs it before signing when the Shield version differs
from the last full run, when a file outside `scripts/` and `packs/` changes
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
`npm test -- --shield /absolute/path/to/shield scripts/credential-environment-packs.test.mjs`.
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

Releases run the selected tests across up to four local workers. Each worker
runs its test files serially and shares schema compilation between them. Set
`--jobs 1` for a serial release run. Standalone `npm test` defaults to one
worker and accepts `--jobs N` to change that limit.

After signing, it commits every path changed since `origin/main`, the set the
release tested, with a message naming each new pack version. It refuses paths
outside the release's files (`packs/`, `public/`, `scripts/`, `schemas/`,
`docs/`, `release.json`, `README.md` and the npm manifests) before committing
anything. It then pushes local `main` without force after confirming
`origin/main` is its ancestor, waits for the **Validate and publish registry**
run for that exact commit, and verifies the live registry, allowing for Pages
propagation. No custom GitHub signing secrets are required.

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
