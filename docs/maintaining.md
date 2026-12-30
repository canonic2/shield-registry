# Maintain and publish packs

Use this guide to change a permission pack, validate it with Shield, and publish
its signed artifacts. Run commands from the registry root with Node 24+.
For a first contribution, start with [CONTRIBUTING.md](../CONTRIBUTING.md).

## Where things belong

| Directory | What goes there |
| --- | --- |
| `src/packs/<pack>/` | Policy, factual inventory, independent decisions, and build recipes for one pack. Multi-pack recipes live with their family or in `src/packs/shared/`. |
| `src/validation/`, `src/registry/` | Shared schema and Shield admission code, catalog and publication checks, signing, and generation of the registry page. |
| `scripts/` | Maintainer commands. Historical builder names link to their implementation so commands in published guides still work. |
| `tests/packs/`, `tests/registry/`, `tests/tooling/`, `tests/native/` | Executable suites by responsibility. The native suite has its own entry point. |
| `test-support/` | Shared test runner, fixtures loaded by tests, timing and cache helpers, and Python drivers. |
| `fixtures/` | Static test-only data, grouped by feature. |
| `schemas/`, `packs/`, `public/` | Emitted schemas, versioned pack artifacts, and signed publication. A release's generated decision files live beside its `pack.yml`. |

To build the maintained recipe for one pack, use `npm run build:pack -- PACK`.
For example, `npm run build:pack -- cloudflare` runs the current Cloudflare
selector-compaction recipe. The table below also identifies the recipe for
reproducing Cloudflare 0.1.0 from its original policy, inventory and cases.
When a pack's maintained recipe changes, update its entry in
[`scripts/build-pack.mjs`](../scripts/build-pack.mjs) and its row below.

## Choose the source

Check Git status and compare the signed `public/catalog.json` with `release.json`.
The catalog records publication; the manifest can contain pending versions.
Reuse a suitable unpublished candidate. A published version, including its guide,
fixtures, license and inventory, must keep its exact bytes.

Current source builders are grouped by capability rather than a release diary:

The Git, Baseline, GitHub, Gate, Hub, AWS and Rust executable-prefix candidates use
`src/packs/shared/build-codex-executable-prefixes.mjs`. The pending Testrun
and Workbench candidates use the same prefix helper in their existing
builders. Run `npm run build:pack -- PACK` for each candidate. Shield's
`codex-executable-prefixes-v1` capability covers CLI invocations with leading
options while the pack's policy continues to decide each invocation. Codex
MCP calls use the existing connection and tool policy. Baseline 0.21.16 builds
on 0.21.15 and adds the `env` prefix: Shield decides `env NAME=value COMMAND`
on the command it launches, so Codex passes those requests to Shield instead of
prompting. AWS 0.2.3 builds on 0.2.2 and adds the `aws` executable prefix, so
Codex hands every AWS CLI invocation to Shield. Shield omits the narrower 0.2.2
service prefixes when it publishes, and the pack's rules still decide each
command. Rust 0.2.12 builds on 0.2.11 and adds the `cargo` and
`~/.cargo/bin/cargo` prefixes. A `~/` prefix needs Shield 0.81.0 and
`codex-home-executable-prefixes-v1`; Shield publishes it both as written and as
the account's absolute path, the two spellings Codex may see.
Validate the batch with
`npm test -- --shield /absolute/path/to/shield tests/packs/shared/codex-executable-prefixes.test.mjs`.

Pack format 2 releases need Shield 0.87.0 or later, which reads no other
format. Each rule, unmet branch and MCP permission takes the decision it had
in the Recommended profile; Loose and Strict are gone. Variables become
settings with the same names, and fixtures keep only the Recommended cases.
`src/packs/shared/pack-format-2.mjs` does the conversion as the last step of
every builder. `src/packs/shared/build-format-2.mjs` converts packs without a
pending candidate from their latest published release; Baseline, GitHub, Rust
and Testrun candidates call the converter in their own builders. Published
format 1 releases keep their bytes and are checked without Shield: their test
files start with the format 1 marker that `test-support/runner.mjs` reads.

| Pack | Policy and fixture sources |
| --- | --- |
| 1Password 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.2 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- 1password`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Android 0.3.0 (pending) | `src/packs/android/build-action-settings.mjs` extends published 0.2.0 to allow emulators, SDK tooling, `bundletool`, `zipalign` and more reading device-shell commands, including pipes into filters. It adds `device_changes`, shared with Apple through `src/packs/shared/device-settings.mjs`, and `tool_installs`; `app_packages` stays. ADB keeps its review for forms it does not name, because its shell runs code on a device. Signing keys, app data, wireless debugging, `adb root` and outside files ask. Regenerate with `npm run build:pack -- android`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/android/android-action-settings.test.mjs`. |
| Android 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.2 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs android`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Ansible 0.4.1 (pending) | `src/packs/ansible/build-host-verification.mjs` extends published 0.4.0. For #152 the credentials review exempts one exact `--ssh-extra-args` value on a single playbook with optional `-i`. The default run review and path checks still apply. Regenerate with `npm run build:pack -- ansible` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-host-verification.test.mjs`. |
| Ansible 0.4.0 | `src/packs/ansible/build-action-settings.mjs` extends published 0.3.0: it adds the `resource_changes` setting, `ask` by default, for `ansible-playbook` runs, and the `package_additions` and `package_publishing` settings that the language packs share, for Galaxy. Runs that name a key, password, Vault or SSH option ask with either value, because 0.3.0 left those unchecked while every run asked. Regenerate with `node src/packs/ansible/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-action-settings.test.mjs`. |
| Ansible 0.3.0 | `src/packs/ansible/build-allow-by-default.mjs` replaces 0.2.0's nine blanket Asks with Allow by default. Each tool's default rule checks the paths it names (playbooks, inventories, key and password files, module paths, configuration, outputs) against the approved folders and asks outside them. Ansible's own default action runs tasks on hosts, so `ansible-playbook` without `--syntax-check` or a `--list-*` option (check mode included), ad-hoc `ansible PATTERN`, `ansible-console` and `ansible-pull` ask; an inspection option wins over run options. Galaxy install, remove, delete, import, publish and setup ask; Vault view, edit, rekey and decryption to standard output ask, and decryption in place or to a file is denied. Ask rules use `options` grammars, which outrank the default rule; a plain `prefix` doesn't. Shield 0.87 refuses `--private-key` in a path check or before another option name as a credential, so grammars declare it last and leave it unchecked, and password prompt flags are left to `unknown_options: skip`. Independent decisions are in `src/packs/ansible/allow-by-default-cases.mjs`. 0.2.0 still reproduces with `node src/packs/shared/build-format-2.mjs ansible`. Regenerate with `node src/packs/ansible/build-allow-by-default.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible/ansible-allow-by-default.test.mjs`. |
| Apple 0.3.1 (pending) | `src/packs/apple/build-signing-metadata.mjs` extends published 0.3.0 for #162. It shares the `signing_metadata` setting and exact query rules with Baseline so either pack can request review. For #165, `provisioning_profiles` checks the resolved file in the app bundle and keeps embedded profiles out of the generic CMS rule. Regenerate with `npm run build:pack -- apple` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-signing-metadata.test.mjs`. |
| Apple 0.3.0 | `src/packs/apple/build-action-settings.mjs` extends published 0.2.0 to allow builds, tests, simulators and inspection in write folders by default, directly and through `xcrun`. It adds `device_changes` and `app_uploads` from `src/packs/shared/device-settings.mjs`, and `package_additions`, `tool_installs`, `package_execution` and `package_publishing`. An Allow with a path check beats the pack's plain-prefix refusals, so the Allows leave out every command with a refused word (`leftOut`). Signing, credentials, developer-account changes, Xcode setup and outside files ask. Regenerate with `node src/packs/apple/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple/apple-action-settings.test.mjs`. |
| Apple 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.2 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs apple`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| AWS 0.4.2 (pending) | `src/packs/aws/build-ecs-metadata.mjs` extends published 0.4.1 for #156. Two closed query grammars allow selected ECS task and definition metadata under `data_reads`. `src/packs/aws/ecs-metadata-cases.mjs` covers nested projections, profile checks and unfiltered output. Regenerate with `npm run build:pack -- aws` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-ecs-metadata.test.mjs`. |
| AWS 0.4.1 | `src/packs/aws/build-s3-downloads.mjs` extends published 0.4.0. `aws s3 cp` from one S3 key to an approved local path or standard output follows `data_reads`, including when `resource_changes` allows uploads. Profile and region restrictions still apply. `src/packs/aws/s3-download-cases.mjs` covers direction, settings, profiles, transport and paths. Regenerate with `node src/packs/aws/build-s3-downloads.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-s3-downloads.test.mjs`. |
| AWS 0.4.0 | `src/packs/aws/build-action-settings.mjs` extends published 0.3.0: it adds the `resource_changes` setting, `ask` by default, for operations that create or change resources and for S3 copies, and the `data_reads` setting, `allow` by default, for records and logs. Deleting, access changes, purchases, turning off protection and running code ask with either value, and secrets stay refused. With `read_only_profiles` set, `data_reads` applies to those profiles only. Regenerate with `node src/packs/aws/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-action-settings.test.mjs`. |
| AWS 0.3.0 | `src/packs/shared/build-format-2.mjs` converts published 0.2.4 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs aws`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| AWS CDK and SAM 0.3.0 (pending) | `src/packs/aws-cdk-sam/build-action-settings.mjs` extends published 0.2.0: it allows local work such as `cdk synth` and `sam build` in write folders, and adds the `resource_changes` and `data_reads` settings it shares with AWS. Bootstrapping, other roles, skipped approvals and files elsewhere ask with either value, and the refusals stay. Regenerate with `npm run build:pack -- aws-cdk-sam`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws-cdk-sam/aws-cdk-sam-action-settings.test.mjs`. |
| AWS CDK and SAM 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs aws-cdk-sam`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Box 0.3.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.2.10 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- box`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Bun 0.3.0 (pending) | `src/packs/bun/build-action-settings.mjs` extends published 0.2.0 to allow Bun project work by default and adds the `package_additions`, `tool_installs`, `package_execution` and `package_publishing` settings. Shield treats Bun as an interpreter from a shell, so named subcommands, common script names and existing script files are trusted there; other `bun NAME` shorthands ask and work as `bun run NAME`. Inline code, remote packages and scripts, `pm trust`, `upgrade` and outside files ask. Prisma, Wrangler, the AWS CDK and Supabase are left to their own packs through `src/packs/shared/package-runners.mjs`, which Node shares. Regenerate with `npm run build:pack -- bun`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/bun/bun-action-settings.test.mjs`. |
| Bun 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs bun`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Cloudflare 0.3.0 (pending) | `src/packs/cloudflare/build-action-settings.mjs` extends published 0.2.0 to allow local work and account metadata, and adds the `resource_changes` and `data_reads` settings it shares with AWS. Secrets, public access, tunnels and unknown commands ask with either value, and the refusals stay. One set of rules covers the package runners, which keeps the pack under 1 MiB. Regenerate with `npm run build:pack -- cloudflare`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare/cloudflare-action-settings.test.mjs`. |
| Cloudflare 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.3 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs cloudflare`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| CodeGraphContext 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- codegraphcontext`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Docker 0.4.0 (pending) | `src/packs/docker/build-action-settings.mjs` extends published 0.3.2 with the `image_pushes` and `volume_removal` settings, Allow by default. Login, signing, plugin pushes, prunes and Compose `-v` on anything but a whole-application `down` still ask. Install it with Baseline 0.21.28, whose Docker reviews no longer override it. Regenerate with `npm run build:pack -- docker`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/docker/docker-action-settings.test.mjs`. |
| Docker 0.3.2 | `src/packs/docker/build-complete-guide.mjs` copies 0.3.1 with a guide that states the whole policy, since 0.3.1's links to withdrawn releases. Only the version and README change. Regenerate with `node src/packs/docker/build-complete-guide.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs`. |
| Docker 0.3.1 | The first Docker release still published. It uses `trust-execution-v1` on the two bounded trusted exec rules; context selection and env-file requirements remain, and explicit child Ask/Deny still applies. Earlier releases and their builders were withdrawn, so it is checked as published against independent `src/packs/docker/trust-execution-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs`. |
| Doppler 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.2 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- doppler`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Gate 0.4.1 (pending) | `src/packs/gate/build-leased-push-destination.mjs` extends published 0.4.0 for #178 and Gate 0.47.0. `mcp-push-force-with-lease-target` checks either a non-protected `destination_branch` or a non-protected `branch`, so omitting `branch` when naming a feature `destination_branch` follows `force_pushes` instead of asking for `/branch`. `mcp-push-force-with-lease-destination` and `mcp-push-force-with-lease-refspec` keep `main`, `master`, `HEAD`, `@`, empty values and protected refspecs at Ask. For Gate 0.47.0, `update-install` asks before `gate update` downloads and replaces the installed executable, while `update-check`, `update-help` and `update-help-short` allow `gate update --check` and built-in help (overriding `unlisted` so unknown options or operands still ask). Regenerate with `npm run build:pack -- gate`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-leased-push-destination.test.mjs`. |
| Gate 0.4.0 | `src/packs/gate/build-action-settings.mjs` extends published 0.3.1 with the `force_pushes`, `remote_branch_deletion` and `remote_changes` settings, declared once for Gate and Git in `src/packs/shared/action-settings.mjs`. Forced remote deletion and `remote rename`, `remove` and `rm` are Allow by default; `ask` also reviews leased pushes and unforced remote deletion, which 0.3.1 allowed. With either value, leased pushes to main or master, forced remote deletion of either, MCP calls that force-delete more than eight remote branches, and `remote set-url` ask, and previews don't. Independent decisions are in `src/packs/gate/action-setting-cases.mjs` and, for the operations Git shares, `src/packs/shared/version-control-setting-cases.mjs`. Regenerate with `node src/packs/gate/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-action-settings.test.mjs`. |
| Gate 0.3.1 | `src/packs/gate/build-batch-removal.mjs` extends published 0.3.0 for Gate 0.44.0. The `cherry_pick` MCP tool gets its own Allow, native permission and `config` path check. `worktree_remove` and its preview check every folder in `paths` as they check `path`, with `field-path-arrays-v1`. Forced deletion of branches on a remote asks, through `branch_remove` with `remote` and `force` and through `gate branch remove --remote NAME --force` or `gate branch -D --remote NAME`; previews, unforced remote deletion and forced local deletion stay Allow. The retained fixture with a malformed `paths` in `worktree_remove_preview` asks instead of allowing. Independent decisions are in `src/packs/gate/batch-removal-cases.mjs`. Regenerate with `node src/packs/gate/build-batch-removal.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-batch-removal.test.mjs`. |
| Gate 0.3.0 | `src/packs/shared/build-format-2.mjs` converts published 0.2.24 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs gate`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Git 0.15.1 (pending) | `src/packs/git/build-approved-repositories.mjs` extends published 0.15.0 for issue #129. Shield reads `git --git-dir=DIR archive` as a plain `git archive` when `DIR` is the working folder's repository, but can't confirm that for a linked worktree of another checkout, so after `cd` to a sibling worktree no rule matched and Baseline asked. `archive-repository-paths` combines the repository check of `log-repository-paths` with the output check of `archive-output-scope-0`, and leaves out `--remote`, `--exec` and `--add-file`. The `log`, `ls-tree` and `diff` rules now accept approved folders instead of only the project. Other commands with `--git-dir` still ask there. Fixtures approve only the registry checkout, so the cases use `-C scripts --git-dir=../.git`, which reaches the same rule. For issue #134, the `no-index-stat-files` gates also accept the whole patch of two regular files, with `--no-ext-diff`, `--no-textconv` and options that only shape the patch. Folders still need `--stat` or `--check`. Independent decisions are in the builder. Regenerate with `npm run build:pack -- git`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-approved-repositories.test.mjs`. |
| Git 0.15.0 | `src/packs/git/build-action-settings.mjs` extends published 0.14.1 with the `force_pushes`, `remote_branch_deletion` and `remote_changes` settings it shares with Gate, and `hook_bypass`. Force pushes and deletions that name the remote and branches other than main and master, and `--no-verify` on `commit` and `rebase`, are Allow by default; `ask` also reviews leased pushes, remote changes, and `--no-verify` on `merge` and `push`, which 0.14.1 allowed. The `leased-push-branch` gates now cover every push that replaces or deletes a remote branch, and refuse wildcard and matching refspecs, `--prune` and unnamed branches with either value; `--mirror` still asks. Independent decisions are in `src/packs/git/action-setting-cases.mjs` and `src/packs/shared/version-control-setting-cases.mjs`. Regenerate with `node src/packs/git/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-action-settings.test.mjs`. |
| Git 0.14.1 | `src/packs/git/build-help.mjs` extends published 0.14.0 with rules for Git's built-in help, which took the decision of the command it describes, so `git reflog show --help` asked. `git COMMAND --help` is Allow for every command, since Git turns it into `git help COMMAND` first; `git GROUP SUBCOMMAND --help` or `-h` for the `groups` that parse their own options; a lone `-h` for the commands in `shortHelp`; and `git help` without `--web`. Each form is matched whole, because `submodule foreach` and `bisect run` pass later words to a program. `reflog-destruction` now matches `delete`, `drop` and `expire` only as the subcommand: as a token scan it outranked the help rules and asked for `git reflog show expire`. Other rules and retained fixtures are unchanged, and one case file is added. The test also runs the forms through the installed Git in a disposable repository. Independent decisions are in `src/packs/git/help-cases.mjs`. Regenerate with `node src/packs/git/build-help.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-help.test.mjs`. |
| Git 0.14.0 | `src/packs/shared/build-format-2.mjs` converts published 0.13.9 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs git`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Go 0.3.0 (pending) | `src/packs/go/build-action-settings.mjs` extends published 0.2.0 to allow the Go toolchain and its common tools by default, with every word checked as a path, and adds the `package_additions`, `tool_installs`, `package_execution` settings. Programs run in place of a tool (`-exec`, `-toolexec`, `-vettool`), `go env -w`, telemetry and outside files ask. Rules for a subcommand also cover `go -C DIR`. `stillAsk` in `action-setting-cases.mjs` names the retained cases that keep asking. Regenerate with `npm run build:pack -- go`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/go/go-action-settings.test.mjs`. |
| Go 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs go`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Graphify 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- graphify`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Hetzner Cloud 0.3.0 (pending) | `src/packs/hcloud/build-action-settings.mjs` extends published 0.2.0: it adds the `resource_changes` setting, `ask` by default, that it shares with AWS. `server create` follows it only with `--ssh-key`, because `hcloud` otherwise prints the root password. Deleting, firewall rules, access, protection and passwords ask with either value, and the refusals stay. Regenerate with `npm run build:pack -- hcloud`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hcloud/hcloud-action-settings.test.mjs`. |
| Hetzner Cloud 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs hcloud`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Hub 0.3.1 (pending) | `src/packs/hub/build-recreate-and-update.mjs` extends published 0.3.0 with the commands Hub 0.95.0 and 0.97.0 added. `process recreate` joins `process-restart` and the `process_recreate` MCP tool joins `mcp-init`, with a native permission, so both are Allow. A recreation always builds from the configuration, so an explicit `--config` or `config` gets the path check of `process run`, with or without `--service`. `hub update` and `hub hook approve` keep asking, now with their own reasons; `update --check` and help are Allow. Independent decisions are in `src/packs/hub/recreate-and-update-cases.mjs`. Regenerate with `npm run build:pack -- hub`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-recreate-and-update.test.mjs`. |
| Hub 0.3.0 | `src/packs/hub/build-action-settings.mjs` extends published 0.2.2 with the `workspace_removal` and `public_routes` settings. `workspace remove` with `--confirm` or `--forget` is Allow by default, and `ask` also reviews the `workspace_remove` and `workspace_data_reset` MCP tools, for projects that turn off Hub's own confirmation with `approvals` in `.hub/config.yml`. `--discard-changes` and `workspace data-reset --confirm` on the command line ask with either value. Creating and changing proxy endpoints and routes on the default controller is Allow by default; deletion, connection changes and other controllers ask with either value. `hub -- COMMAND`, with `--project` or `-w`, and `workspace create -- COMMAND` are Allow like `process exec`. Independent decisions are in `src/packs/hub/action-setting-cases.mjs`. Regenerate with `npm run build:pack -- hub`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-action-settings.test.mjs`. |
| Hub 0.2.2 | `src/packs/hub/build-agent-turns.mjs` extends published 0.2.1 with the agent terminal control Hub 0.92.0 added. `hub agent read` joins `agent-watch`; `hub agent interrupt` and `answer` get `agent-turn`, and the `agent_interrupt` and `agent_answer` MCP tools get `mcp-agent_turn` and native permissions, so they are Allow like `agent message` instead of asking as unlisted. Their help is Allow from any folder. Other rules and retained fixtures are unchanged. Reviewed against Hub 0.92.0. Independent decisions are in `src/packs/hub/agent-turn-cases.mjs`. Regenerate with `node src/packs/hub/build-agent-turns.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-agent-turns.test.mjs`. |
| Hub 0.2.1 | `src/packs/hub/build-report-analysis.mjs` extends published 0.2.0 with the report analysis Hub 0.90.0 added. `hub report summary`, `compare`, `benchmark` and `export` join `report-read`, and `report_summary`, `report_compare` and `report_benchmark` join the report MCP tools, so they are Allow instead of asking as unlisted. The `cli-report-project-paths` check also covers `--baseline` against the read folders and `--save-baseline`, `--output` and `-o` against the write folders. Other rules are unchanged; the retained fixture that used `report export` as an unlisted command is dropped. Reviewed against Hub 0.90.0. Independent decisions are in `src/packs/hub/report-analysis-cases.mjs`. Regenerate with `node src/packs/hub/build-report-analysis.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-report-analysis.test.mjs`. |
| Hub 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.31 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs hub`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Java 0.3.0 (pending) | `src/packs/java/build-action-settings.mjs` extends published 0.2.0 to allow Maven, Gradle, their wrappers and everyday JDK tools in write folders by default, and adds the `package_publishing` and `package_execution` settings. The `*-operation` reviews become fallbacks, so Baseline does not allow forms the pack leaves out. Wrappers are allowed by relative path only, because an Allow cannot check an executable's location. Files outside the project, `exec:exec`, `--scan`, credentials, signing and network listeners ask. Regenerate with `npm run build:pack -- java`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/java/java-action-settings.test.mjs`. |
| Java 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs java`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Node 0.8.3 (pending) | `src/packs/node/build-declared-installs.mjs` extends published 0.8.2. For #151 the npm install rules without package operands accept `--package-lock-only`. The leading folder form checks the same option in its path grammar. For #145 and #146, `src/packs/node/manager-inspection.mjs` checks option-only installs and exempts direct version and built-in help requests from the manager restriction. Package operands, other executables and settings overrides keep their own checks. For #155, `src/packs/node/pnpm-scripts.mjs` allows the two false spellings of pnpm’s dependency check option before scripts and checks package folders. Regenerate with `npm run build:pack -- node` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-declared-installs.test.mjs`. |
| Node 0.8.2 | `src/packs/node/build-commitlint-folder.mjs` extends published 0.8.1 for issue #126 by allowing Commitlint after the manager's folder option, as in `yarn --cwd DIR commitlint` or `pnpm --dir DIR commitlint`. `yarn-folder-scripts` leaves out tools with their own rules, and `manager-unlisted-review` decided the command before Shield could read it as `yarn commitlint` run from the folder. The rule takes the options of `ecosystem-manager-commitlint-cwd` and the folder check of `yarn-folder-scripts`. Relative `--config` and `--edit` paths, module options and a second `--cwd` ask. Other tools with their own rules, such as ESLint, still ask in this form, and so does Corepack. For issue #131, `oxfmt --stdin-filepath PATH` is an exception to the `oxfmt` effects review when it is the only argument, and the project rule checks its path. The pack has about 13 KiB left under the 1 MiB limit. Independent decisions are in the builder. ESLint accepts a quoted pattern after a plain project folder; its effects rule reads each word as written, because a resolved path can hide a `..` in braces. Knip accepts its own `reporters`, and any other value falls to the review of unlisted forms. Regenerate with `node src/packs/node/build-commitlint-folder.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-folder.test.mjs`. |
| Node 0.8.1 | `src/packs/node/build-audits.mjs` extends published 0.8.0 for issue #124 by allowing `yarn npm audit`, Yarn 1's `yarn audit` and `pnpm audit`, also through Corepack and with a checked `--cwd` or `--dir` folder. The rules in `src/packs/node/audit-rules.mjs` take their programs and folder checks from the pack's lookup rules. `yarn npm audit` accepts any option, because none writes or names a path. The others list their options: the managers' shared options can name folders, configuration or another registry, and `pnpm audit` writes with `--fix`, `--interactive`, `--ignore` and `--ignore-unfixable`. `project_node_tests` now defaults to `enabled` for compatibility with saved answers. The `ask` choice applies even with a Codex test prefix. The preview checks project paths and execution also requires existing files and a clean `NODE_OPTIONS`. `src/packs/node/project-test-default-cases.mjs` covers both. The pack has about 22 KiB left under the 1 MiB limit. Regenerate with `node src/packs/node/build-audits.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-audits.test.mjs`. |
| Node 0.8.0 | `src/packs/node/build-action-settings.mjs` extends published 0.7.1 with the `package_additions`, `tool_installs`, `package_execution`, `package_publishing` and `browser_runs` settings, Allow by default, directly and through Corepack. The unlisted-command reviews stay, so each setting has an Allow for its default. The execution Allow leaves out Prisma, Wrangler, the AWS CDK and Supabase: Prisma's pack reviews `npx prisma` only as a fallback, which the Allow would override. `pack.yml` is about 1,014,000 bytes, close to the 1 MiB artifact limit, so compact it before adding many rules. Regenerate with `npm run build:pack -- node`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-action-settings.test.mjs`. |
| Node 0.7.1 | `src/packs/node/build-working-scripts.mjs` extends published 0.7.0 so `node FILE` runs an existing script in any approved write folder, such as the session scratchpad, without asking. `node-trusted-working-script` needs Shield 0.92.0, the first release that accepts `trust_execution` for the `write` root. The path check of `node-project-script` moves from its requirements to its conditions, so its unmet Ask no longer overrides the new rules. Scripts anywhere else match no rule and ask. Retained fixtures are unchanged. Independent decisions are in `src/packs/node/working-script-cases.mjs`. Regenerate with `node src/packs/node/build-working-scripts.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-working-scripts.test.mjs tests/packs/shared/scratchpad-tools.test.mjs`. |
| Node 0.7.0 | `src/packs/shared/build-format-2.mjs` converts published 0.6.15 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs node`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| OpenSearch and Elasticsearch 0.3.0 (pending) | `src/packs/opensearch-elasticsearch/build-action-settings.mjs` extends published 0.2.0 with the `resource_changes` setting, `ask` by default, for changing documents and indices, and `data_reads` for searches and metadata. `opensearch-cli`, `elastic` and the `local_http` rules sort requests by method and API path. Web rules share one rank, so each web review leaves out what its Allow covers. Deleting an index, security, snapshots and cluster settings ask with either value. Regenerate with `npm run build:pack -- opensearch-elasticsearch`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/opensearch-elasticsearch/search-action-settings.test.mjs`. |
| OpenSearch and Elasticsearch 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs opensearch-elasticsearch`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| OpenTofu 0.3.0 (pending) | `src/packs/iac/build-action-settings.mjs` extends published 0.2.0, together with Terraform, to allow planning, validation and inspection in write folders, and adds the `resource_changes` setting from `src/packs/shared/remote-settings.mjs`, `ask` by default. Destroying, state surgery, commands that print secrets and unknown commands ask with either value. Regenerate with `npm run build:pack -- opentofu`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-action-settings.test.mjs`. |
| OpenTofu 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs opentofu`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| PHP 0.3.1 (pending) | `src/packs/php/build-working-directory.mjs` extends published 0.3.0 for #158 and #168. Shield resolves `--working-dir` and `-d` to approved write folders and checks Composer commands and relative file arguments there. Unresolved paths, read-only folders and outside option values still ask. Global flags such as `-q` no longer hide risky operations or the `package_additions` choice. For #168, `src/packs/php/migration-rollbacks.mjs` moves `migrate:rollback` out of `*-destructive-artisan`: `help migrate:rollback`, `--help` and `--pretend` are always allowed, local rollbacks follow the `migration_rollbacks` setting (`allow` by default), and `--force`, `--env` (attached or separate) and production environments ask with either value. `migrate:fresh`, `migrate:refresh`, `migrate:reset` and `db:wipe` stay denied. Regenerate with `npm run build:pack -- php` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php/php-working-directory.test.mjs`. |
| PHP 0.3.0 | `src/packs/php/build-action-settings.mjs` extends published 0.2.0 with the `package_additions`, `tinker_sessions` and `public_sharing` settings, Allow by default. `composer global`, `composer exec`, another working folder and Tinker in production still ask. Regenerate with `node src/packs/php/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php/php-action-settings.test.mjs`. |
| PHP 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.4 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs php`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| PostgreSQL 0.3.0 (pending) | `src/packs/postgresql/build-action-settings.mjs` extends published 0.2.0 with the `resource_changes` setting, `ask` by default, for SQL that changes a database, `psql -f`, restores and maintenance, and `data_reads` for queries and `pg_dump`. psql can start programs, so each Allow lists its options and the statements it accepts, and other forms keep their review or refusal. SQL with a serious effect, such as `DROP`, asks with either value. Regenerate with `npm run build:pack -- postgresql`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/postgresql/postgresql-action-settings.test.mjs`. |
| PostgreSQL 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs postgresql`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Prisma 0.4.0 (pending) | `src/packs/prisma/build-action-settings.mjs` extends published 0.3.0: it allows local work such as `generate` and `format` in write folders, and adds the `resource_changes` setting, `ask` by default, for `migrate dev`, `migrate deploy`, `db push` and `db seed`, because the command does not show which database they change. Each Allow lists its options, so other forms keep their review or refusal. Regenerate with `npm run build:pack -- prisma`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-action-settings.test.mjs`. |
| Prisma 0.3.0 | `src/packs/prisma/build-schema-checks.mjs` extends published 0.2.0 with Allow rules on the direct and runner routes, except `dlx`: `validate`, `migrate diff` between schema files or empty states, and `generate` with a `--schema` in an approved write folder. The option lists leave out everything that reaches a database or loads another configuration, so those forms and every other command keep asking; `migrate reset` stays Deny. Versioned packages such as `prisma@7` still ask. Retained `prisma validate` rows are now Allow. Independent decisions are in `src/packs/prisma/schema-check-cases.mjs`. Regenerate with `node src/packs/prisma/build-schema-checks.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/prisma/prisma-schema-checks.test.mjs tests/packs/shared/scratchpad-tools.test.mjs`. |
| Prisma 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs prisma`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Python 0.3.1 (pending) | `src/packs/python/build-basedpyright-module.mjs` extends published 0.3.0 for #172 by adding `basedpyright` to the trusted development modules in `python-module`. Regenerate with `npm run build:pack -- python` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python/python-basedpyright-module.test.mjs`. |
| Python 0.3.0 | `src/packs/python/build-action-settings.mjs` extends published 0.2.0 to allow Python project tools by default, with every word checked as a path, and adds the `package_additions`, `tool_installs`, `package_execution` and `package_publishing` settings. The interpreter runs only scripts in write folders and the modules listed in the builder, through `trust_execution`; inline code, standard input and other modules ask. New cases run directly and through a shell, because Shield reviews an interpreter differently there. `stillAsk` names the retained cases that keep asking. Regenerate with `node src/packs/python/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python/python-action-settings.test.mjs`. |
| Python 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.2 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs python`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Repomix 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- repomix`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Serena 0.2.0 (pending) | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `npm run build:pack -- serena`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| SQLite 0.3.2 (pending) | `src/packs/sqlite/build-backup-guidance.mjs` extends published 0.3.1 for #164. The review for an absolute `.backup` destination explains why `-readonly` still writes a file and shows a working-directory-relative example. Shield cannot resolve the filename inside the dot-command. Regenerate with `npm run build:pack -- sqlite` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-backup-guidance.test.mjs`. |
| SQLite 0.3.1 | `src/packs/sqlite/build-leading-comments.mjs` extends published 0.3.0 for issue #132 by accepting line comments before a statement. SQLite takes an argument that starts with `-` as an option, and `--A` as an archive command, so there the dashes need a space or a line end after them; SQLite refuses that form itself. Rules can't see where standard input comes from, so `< report.sql` still asks like a pipe, and the review names `.read`. Independent decisions are in the builder. Regenerate with `node src/packs/sqlite/build-leading-comments.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-leading-comments.test.mjs`. |
| SQLite 0.3.0 | `src/packs/sqlite/build-action-settings.mjs` extends published 0.2.0 to allow SQL and named dot-commands on databases in write folders, and adds the `data_changes` setting. The sqlite3 shell can start programs, so its review stays for everything the pack does not name, including statements on standard input. SQL that opens files, loads extensions or starts an editor asks. Regenerate with `npm run build:pack -- sqlite`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite/sqlite-action-settings.test.mjs`. |
| SQLite 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs sqlite`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| SSH 0.3.1 (pending) | `src/packs/ssh/build-local-lists.mjs` extends published 0.3.0. For #150 local `rsync` accepts one local `--files-from` list. Check the list and both trees for read access, and the destination for write access unless the command is a dry run. Remote rules stay unchanged. Regenerate with `npm run build:pack -- ssh` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-local-lists.test.mjs`. |
| SSH 0.3.0 | `src/packs/ssh/build-action-settings.mjs` extends published 0.2.0 with the `ssh_hosts` list, which allows `scp` and `rsync` copies between the project and listed hosts, and allows local copies and read-only key commands. A local `rsync` takes any number of sources and listed options. An Allow accepts one remote path and no other word with a colon, and a precondition requires a listed host, because only a precondition can join a list with other text. `ssh` keeps asking: Shield 0.92 reviews it in every shell command, whatever a pack allows. Regenerate with `node src/packs/ssh/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ssh/ssh-action-settings.test.mjs`. |
| SSH 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs ssh`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Supabase 0.3.0 (pending) | `src/packs/supabase/build-action-settings.mjs` extends published 0.2.2: it allows local development, directly and through `npx` and `bunx`, and adds the `resource_changes` setting, `ask` by default, and the `data_reads` setting that it shares with AWS, for the CLI and MCP tools. Each CLI Allow is an `options` rule that outranks the review of the same command, so the reviews and refusals stay unchanged. Regenerate with `npm run build:pack -- supabase`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/supabase/supabase-action-settings.test.mjs`. |
| Supabase 0.2.2 | `src/packs/supabase/build-complete-guide.mjs` copies 0.2.1 with a guide that states the whole policy, since 0.2.1's links to withdrawn releases. Only the version and README change. Regenerate with `node src/packs/supabase/build-complete-guide.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs`. |
| Supabase 0.2.1 | A Supabase release with no database verifier or `test_db_container` setting; database tests ask for code execution. 0.1.2 to 0.2.0 and their builders were withdrawn, so it is checked as published against independent `src/packs/supabase/without-db-verification-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs`. `fixtures/supabase/read-only-postgres.sql` verifies read-only transaction behavior with `psql -X --file fixtures/supabase/read-only-postgres.sql` as the administrator of a disposable, empty PostgreSQL database; hosted Supabase requires a separate check. |
| Terraform 0.3.0 (pending) | `src/packs/iac/build-action-settings.mjs` extends published 0.2.0, together with OpenTofu, to allow planning, validation and inspection in write folders, and adds the `resource_changes` setting from `src/packs/shared/remote-settings.mjs`, `ask` by default. Destroying, state surgery, commands that print secrets and unknown commands ask with either value. Regenerate with `npm run build:pack -- terraform`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-action-settings.test.mjs`. |
| Terraform 0.2.0 | `src/packs/shared/build-format-2.mjs` converts published 0.1.1 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs terraform`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Workbench 0.5.2 (pending) | `src/packs/workbench/build-capture-guidance.mjs` extends published 0.5.1. For #149 the guide and fixtures show how to get a project copy with `workbench page screenshot --save`. The hook test checks Baseline 0.21.31’s refusal and the saved file. Workbench permissions stay unchanged. Regenerate with `npm run build:pack -- workbench` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-capture-guidance.test.mjs`. |
| Workbench 0.5.1 | `src/packs/workbench/build-project-setup.mjs` extends published 0.5.0 for Workbench 0.29.0. `project_setup` gets its own Allow and native permission, and `page_resolve` its own Allow. `workbench setup` asks when an option selects agents or their tool permissions, like `workbench mcp setup`, and when `--project` or `--config` is outside approved write folders; `--dry-run` and setup that only prepares the project stay Allow. `workbench runtime install --file` checks the archive against approved read folders. Other rules and every retained fixture are unchanged. Independent decisions are in `src/packs/workbench/project-setup-cases.mjs`. Regenerate with `node src/packs/workbench/build-project-setup.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-project-setup.test.mjs`. |
| Workbench 0.5.0 | `src/packs/shared/build-format-2.mjs` converts published 0.4.4 to pack format 2 with `src/packs/shared/pack-format-2.mjs`. Each rule keeps its Recommended decision, variables become settings, and the fixtures keep the Recommended cases. Regenerate with `node src/packs/shared/build-format-2.mjs workbench`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`. |
| Node 0.6.14 (pending) | `src/packs/node/build-install-options.mjs` extends published 0.6.13 with option-only pnpm installs, including `corepack pnpm install --reporter=append-only`, without enumerating output flags. Package operands, destination/configuration/registry overrides and trust changes keep their review. Independent decisions are in `src/packs/node/install-options-cases.mjs`. Regenerate with `npm run build:pack -- node`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-install-options.test.mjs`. |
| Baseline 0.21.31 (pending) | `src/packs/baseline/build-text-filters.mjs` extends published 0.21.30 for #141 and #142. `read-awk-expressions` checks comparisons, logical OR, regular expressions and quoted strings while retaining the file checks of `read-awk-program`. `read-jq-filters` leaves program files and inline filters with inputs to Shield. Shield 0.92.0 or later checks the program file contents. `stdin-jq-fields` covers field selections and string tests without a file. For #148, `process-exact-name` allows `pgrep -lx` and `-xq` without full argument matching. `review-pgrep` suggests those forms. For #149 the host file-read refusal gives a Workbench capture as an example of saving output in the project. Decision cases are in `src/packs/baseline/text-filter-cases.mjs`. For #143 and #144, `src/packs/baseline/listings-and-backups.mjs` checks sed backups as write targets and uses Shield’s extended `ls` model to check GNU and BSD listing options. Unknown options ask. For #162, `src/packs/shared/signing-metadata.mjs` adds the `signing_metadata` choice for two exact macOS identity and public certificate lookups. It defaults to `allow`. Password reads, dumps and exports stay denied. For #163, #166 and #167, `src/packs/baseline/stream-filters.mjs` handles simple slash-containing brackets on stdin, bare `awk` getline and escaped newlines in `sed` replacements. For #165, `provisioning_profiles` shares the Apple pack’s checks for an existing `embedded.mobileprovision` in a readable app bundle. For #170, `read-awk-expressions` admits a literal `@` inside simple regex patterns while keeping `@include`, `@load` and indirect `@fn()` calls at Ask. For #173, #174 and #175, `src/packs/baseline/env-cd-grep.mjs` allows any number of `env NAME=VALUE` assignments before a command while keeping assignment-only `env` at Ask, updates `navigate-cd` guidance to suggest absolute read operands for read-only folders without relaxing the write-root boundary, and allows `grep -C NUM` / `--context NUM` with a separate count while checking file operands and `-f` files and keeping bare `-C`/`--context` denied. Regenerate with `npm run build:pack -- baseline` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-text-filters.test.mjs`. |
| Baseline 0.21.30 | `src/packs/baseline/build-find-deletions.mjs` extends published 0.21.29 for issue #128 by deciding `find -delete` by its folders, as `rm -r` is. Shield doesn't model what `-delete` removes, so the `find-delete-folders` gate requires a start folder, accepts only listed tests, and checks every other word as a folder that is removed with its whole tree, with the paths of `remove-rm`. `-L`, `-H`, `-f`, `-exec` and options that write files still ask. For issue #127, the `shared-unsupported-cat` fallback has no guidance of its own, because guidance replaces Shield's message, which quotes the substitution, wildcard or variable it couldn't resolve. `tail -F` and `wc --files0-from` get their own rules and advice. `find` leaves `review-unparsed-known` for its own `review-find` fallback, so a search with an unreadable word, such as `find $DIR`, gets Ask instead of Deny. For an Ask with only its own guidance, Shield's agent hook returns the request to the agent to rewrite and doesn't prompt the person. For issue #130, `read-diff` stops at the first file, because Shield's model of `diff` takes a later option for a file; `read-diff-checked-operands` decides that order. `tests/packs/shared/scratchpad-folders.test.mjs` checks the rewrite, and the requests reported in issues #125 to #139, through the hook with a real temporary folder. Independent decisions are in the builder. `src/packs/baseline/perl-scripts.mjs` adds `edit-perl`, which trusts Perl only for a script its pattern reads as `s`, `tr` and `y` statements without code. The hook reports `PERL5OPT`; `edit-perl-form` decides a direct request without that evidence, and `review-perl-attached` asks when `-e` or `-i` has attached text, which Shield and Perl read differently. Shell scripts still ask, because Shield honors `trust_execution` only for script interpreters. Regenerate with `node src/packs/baseline/build-find-deletions.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-deletions.test.mjs`. |
| Baseline 0.21.29 | `src/packs/baseline/build-copy-options.mjs` extends published 0.21.28 for issue #111 by deciding `mkdir` and `cp` by their folders. `write-mkdir` checks every folder with `argument_paths`, so `-m`, `-v` and unlisted options pass. `copy-cp` keeps Shield's copy model for `-f`, `-i`, `-n` and `-v`, which also follows links in the destination folder. That model never clears a recursive copy, so `copy-cp-options` checks one source and its destination by operand index, and `copy-cp-options-many` requires every path of a longer copy in an approved write folder. Both check whole trees and ask for `.git`, `.shield`, `.env` and agent settings. Unlisted `cp` options, such as `-t`, `-L` and `--parents`, ask through `review-cp`. For issue #117, `src/packs/baseline/sed-scripts.mjs` allows `sed` scripts with `{…}` blocks and commands without arguments. Shield 0.93.0 doesn't model them, so the `-blocks` rules accept only commands that name no file and check the operands with `argument_paths`. It also rewrites the patterns of the other `sed` rules: a script whose brackets hold its delimiter, which macOS and GNU sed split differently, now asks. For issue #118, `src/packs/baseline/gate-help.mjs` leaves Gate out of the `shield-policy-argv-write-*` rules and gives it `shield-policy-gate-write-*` copies that skip `--help` and `-h`, because Shield 0.93.0 counts `gate discard --help` as discarding the checkout. Its cases need a project with a `gate.yml`, which the test creates. `src/packs/baseline/find-newer-searches.mjs` expects Allow for `find -newer FILE`, whose file Shield 0.94.0 checks, so the fixtures need that version; suites of published versions adjust these decisions in `test-support/published-baseline-fixtures.mjs`. It also adds cases for the `grep` searches of issue #110. Regenerate with `node src/packs/baseline/build-copy-options.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-copy-options.test.mjs`. |
| Baseline 0.21.28 | `src/packs/baseline/build-docker-reviews.mjs` extends published 0.21.27 by making its reviews of `docker rm`, `rmi`, `volume rm` and `system prune` fallback rules. As regular rules they outranked the Docker pack, so its Allows and `volume_removal` setting had no effect. Without the Docker pack they ask as before. It also allows `tar` to create from, and extract into, a checked `-C` folder, and `cargo run`, which Baseline both allowed and reviewed. Regenerate with `node src/packs/baseline/build-docker-reviews.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-docker-reviews.test.mjs`. |
| Baseline 0.21.27 | `src/packs/baseline/build-sort-output.mjs` extends published 0.21.26 by changing `review-sort-output` from Ask to Allow. The rule already required its inputs in approved read folders and its output in approved write folders, and now excludes all of `.shield` as output; when a check is unmet, the `review-sort` fallback asks as before. The rule keeps its ID so project overrides still apply. Two retained rows with an approved output change to Allow. Independent decisions are in `src/packs/baseline/sort-output-cases.mjs`. Regenerate with `node src/packs/baseline/build-sort-output.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-sort-output.test.mjs tests/packs/shared/scratchpad-tools.test.mjs`. |
| Baseline 0.21.26 | `src/packs/baseline/build-shield-inspection.mjs` extends published 0.21.25 for Shield 0.87.0 and later, which leaves an agent's read-only `shield` commands to ordinary policy and refuses the changing ones itself. New rules allow `status`, `doctor`, the `list`, `show`, `info`, `search`, `read` and `compare` commands, `policy evaluate`, and `--dry-run` with `setup`, `mcp setup` or `policy migrate`, for the installed `shield` names only. `--project`, `--config`, `--input` and the evaluated file must be in approved read folders, and `--cache-dir` and `--debug-log-dir` in approved write folders; otherwise they ask. `shield-unlisted` still denies every other form. The retained rows for `shield status` and a filtered `shield rule list` are replaced. Independent decisions are in `src/packs/baseline/shield-inspection-cases.mjs`. Regenerate with `node src/packs/baseline/build-shield-inspection.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shield-inspection.test.mjs`. |
| Baseline 0.21.25 | `src/packs/baseline/build-profile-wording.mjs` extends published 0.21.24 by removing text about the Strict profile, which pack format 2 dropped. `unclassified-argv` loses its guidance: Shield shows an applied rule's guidance in place of its own explanation, so commands that asked for another reason, such as an unresolved `cd`, were reported as "Strict asks before running a program no installed pack covers". The `web-search` reason and the shared reason for destructive or host-wide changes no longer mention Strict. An Allow rule should carry no guidance. It also drops `kind: file` from the operand check in `read-shasum-artifact` and `read-digest`, as 0.21.22 did for tar listings: after a command that may change files Shield can't establish that a file exists, so `cargo build; shasum -a 256 target/debug/acme` asked through `review-unparsed-known`. Paths are still checked, and `shasum` keeps its Perl environment condition. The `env-assignments-1` to `-8` rules allow `env NAME=value COMMAND`: Shield decides the launched command and asks for variables that choose code, but `review-unparsed-known` also asked for `env` itself. A command must follow the variables, because `env NAME=value` alone prints the environment. Shield looks behind `env` only in shell commands, not in a bare argv, as for `timeout`. Other rules are unchanged, and two case files are added. One retained decision changes: `loopback-ipv6-loopback`, an unquoted `curl -s http://[::1]:8080/status`, is Allow like the quoted URL, because Shield 0.91.0 resolves wildcards in folder names (`src/packs/baseline/resolved-url-case.mjs`). Its fixtures therefore need Shield 0.91.0; earlier versions ask. The suites of 0.21.22 to 0.21.24 replay their published fixtures through `test-support/published-baseline-fixtures.mjs`, which applies that decision on 0.91.0 and later. Independent decisions are in `src/packs/baseline/checksum-cases.mjs` and `src/packs/baseline/env-cases.mjs`. Regenerate with `node src/packs/baseline/build-profile-wording.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-profile-wording.test.mjs tests/packs/baseline/baseline-env.test.mjs`. |
| Baseline 0.21.24 | `src/packs/baseline/build-awk-programs.mjs` extends published 0.21.23 for issue #108 with `read-awk-program` and `stdin-awk-program`, which allow any inline awk program that names none of `system`, `getline`, `\|`, `>`/`>>` (`>=` stays allowed), `@`, `ARGV` or `ENVIRON` and doesn't start with `-`, with `-F` and `-v NAME=VALUE` as leading options. `read-awk-program` checks its operands with `argument_paths`, since Shield's awk model behind `read-awk`'s `requirements.targets` only models `{print $N}`; operands outside approved folders or in protected ones fall to `review-awk` and ask. `read-awk` and `stdin-awk-read` are unchanged, so `{print $N}` there is still denied. `review-awk` now names the excluded forms in its guidance. Comparisons with `>` and regexes containing `\|` still ask. Retained fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/baseline/awk-program-cases.mjs`. Regenerate with `node src/packs/baseline/build-awk-programs.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-awk-programs.test.mjs`. |
| Baseline 0.21.23 | `src/packs/baseline/build-retired-protection.mjs` retains 0.21.22's exact `protection_set` rule and fixtures for older Shield clients, and records the retirement window in the pack guide. First absent in Shield 0.88.0; removal is deferred through three subsequent published feature releases, earliest 0.91.0. `tests/packs/baseline/baseline-shield.test.mjs` expects the tool in the MCP catalog only before Shield 0.88.0. Regenerate with `npm run build:pack -- baseline`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-retired-protection.test.mjs`. |
| Baseline 0.21.22 | `src/packs/baseline/build-tar-listing.mjs` extends published 0.21.21 by dropping `kind: file` from the archive check in `archive-tar-list` and `archive-tar-list-long`. Shield can't establish that a file exists while another command in the request may change files, so `tar -tvzf acme.tar.gz \| head` matched no rule and asked. The archive's path is still checked against the read roots and protected folders, so a missing file or a folder there is now allowed and tar reports the error. The new `archive-tar-version` rule allows exactly `tar --version`, which asked through the fallback. Other rules, the inventory and retained fixtures are unchanged, and one case file is added. The release is in pack format 2: each rule keeps its Recommended decision and the fixtures keep the Recommended cases. Shield still recognizes 38 of the 40 reviewed rules; `review-find-actions` and `unclassified-argv` stopped matching at published 0.21.20, before this release. Independent decisions are in `src/packs/baseline/tar-listing-cases.mjs`; a link to an outside file runs in a test-owned project. Regenerate with `npm run build:pack -- baseline`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-listing.test.mjs`. |
| Baseline 0.21.21 | `src/packs/baseline/build-stat-options.mjs` extends published 0.21.20 by setting `unknown_options: skip` on `metadata-stat`, so `stat` accepts every option in every profile, such as BSD `-t timefmt` and GNU `--cached`: no `stat` option writes, runs a program or reads beyond file metadata. It also drops programs that only print or wait (`harmless`: `date`, `true`, `false`, `:`, `seq`, `sleep`, `uname`, `pwd`, `ulimit`, `pg_isready`) from `review-unparsed-known`, so their unparsed forms, such as `date -r 1797469278`, fall to `unclassified-argv` and are allowed outside Strict. Programs whose unknown forms can run code, write, reach the network, print command lines or fail a path check stay reviewed, including `ps`, `pgrep`, `ipconfig`, `mktemp`, `uuidgen` and the digest tools. A new `date-set-option` fallback asks for `-s`/`--set` anywhere in a `date` command, which `date-change-clock` only matched first. Tools Baseline allows take options it doesn't list. `checkedOperands` adds a `<rule>-checked-operands` rule after `read-diff`, `read-cmp`, `read-comm`, `read-paste`, `read-column`, `read-nl` and `write-tee`, like the existing cat and sort ones. Each new rule checks every operand against its source rule's paths, and only `diff --from-file`/`--to-file` are forbidden there and left to review. `openRules` sets `unknown_options: skip` on `text-tr`, `filesystem-space`, `space-du`, `type-file` and `list-tree`, which check no paths, and forbids `du --files0-from`, `file -C`/`--compile` and `tree -o`/`-R`. Other rules, the inventory and retained fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/baseline/stat-option-cases.mjs`, `src/packs/baseline/unparsed-harmless-cases.mjs` and `src/packs/baseline/unknown-option-cases.mjs`. Regenerate with `npm run build:pack -- baseline`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-stat-options.test.mjs`. |
| Baseline 0.21.20 (pending) | `src/packs/baseline/build-find-follow-links.mjs` extends published 0.21.19 by dropping `-follow` and the `-H`/`-L` leading options from `review-find-actions`: following links lists more names but reads no contents, and Shield 0.86.0 checks those walks as listings over their start folders. Actions, output files and reference-file tests keep their decisions. It also stops denying for missing coverage: `unclassified-argv` allows a program no installed pack covers in Loose and Recommended and asks in Strict, and the 13 tool fallbacks that denied (`review-sed`, `review-jq`, `shared-unsupported-cat` and the others in `fallbackDecisions`) ask. A new `review-unparsed-known` fallback asks for unparsed forms of the other programs Baseline's rules name, and for shells and interpreters it has no rules for. A new `shield-unlisted` fallback keeps denying Shield's operator commands and programs named like Shield. Retained fixtures whose Deny came from those fallbacks change by reviewed family, listed with `changedDecision` in `src/packs/baseline/fallback-cases.mjs`. Other rules, the inventory and other fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/baseline/find-follow-link-cases.mjs` and `src/packs/baseline/fallback-cases.mjs`; an outside link runs in a test-owned project. Regenerate with `npm run build:pack -- baseline`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-follow-links.test.mjs`. |
| Baseline 0.21.19 | `src/packs/baseline/build-tar-prefixes.mjs` adds Codex executable prefixes for every declared Baseline CLI tool and alias. It retains published 0.21.18's rules, inventory and fixtures unchanged. The focused suite independently checks multi-file archive creation, extraction review and denied paths and program options for each tool and its system-path spellings. Regenerate with `npm run build:pack -- baseline`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-prefixes.test.mjs`. |
| Git 0.13.7 (pending) | `src/packs/git/build-no-index-check.mjs` allows `git diff --no-index --check` on approved files, with `/dev/null` as the first file for a new one. Independent decisions are in `src/packs/git/no-index-check-cases.mjs`; path checks run in a test-owned project. Regenerate with `npm run build:pack -- git`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-no-index-check.test.mjs`. |
| Git 0.13.9 (pending) | `src/packs/git/build-git-file-selectors.mjs` extends published 0.13.8 so `--git-dir` naming a linked worktree's Git file, such as `.gate/repos/public/.git` in a Hub-made Gate checkout, decides like a Git folder in the project. `log`, `ls-tree`, `diff` and the Gate `stash apply` form set `accept: verified_main_checkout` on `--git-dir` (Shield 0.83.0, `argument-path-git-file-v1`): the administrative folder must link back to the Git file, and every repository folder must be in the project or the Hub-verified main checkout. The four `*-gitfile` rules that asked for every Git file are removed; a Git file pointing elsewhere keeps its review. A missing `--git-dir` now asks, since there is nothing to verify: the 15 retained `gate-stash-*` and `tree-repository-paths-gate-*` cases, which run where `.gate/repos/public/.git` does not exist, change from Allow to Ask in Loose and Recommended (`missingGateDirectory`). The 15 `no-index-stat-files-*` gates also accept two folders for `--stat` and `--check` with `--no-ext-diff --no-textconv`, through a recursive path check over each tree; Git compares links inside them as links. A folder outside the read roots, or a walk covering protected entries such as the project root, keeps the review. Independent decisions are in `src/packs/git/git-file-selector-cases.mjs`; Git-file layouts run in a test-owned project. Regenerate with `npm run build:pack -- git`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-file-selectors.test.mjs`. |
| Git 0.13.8 | `src/packs/git/build-local-changes.mjs` allows, in Loose and Recommended, operations whose only risk is losing local work when Git runs in an approved writable folder: hard resets, worktree `restore`, forced checkout and switch, `clean` without `-x`/`-X`, forced `rm` and `mv`, branch and tag deletion, stash drop and clear, worktree prune and removal of a writable worktree. Otherwise the 0.13.7 decision applies, and Strict keeps it. Token scans that cannot allow become option grammars, with the scan kept as a precondition. Independent decisions and the reviewed retained changes are in `src/packs/git/local-change-cases.mjs`. Regenerate with `npm run build:pack -- git`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-local-changes.test.mjs`. |
| GitHub 0.11.33 (pending) | `src/packs/github/build-text-options.mjs` extends published 0.11.32 for #176. `cli-repository` and `cli-repository-required` consume body, title, subject and notes values when checking `-R` and `--repo`. `cli-repository-text` checks short `-b` and `-t` options on issue and pull request commands so a Markdown bullet can neither supply nor hide a repository choice. Decision cases are in the builder. For #147, `src/packs/github/scoped-api-search.mjs` adds a plain GET branch to `cli-api-account-read`. Its `setting-regex-parts-v1` selector checks each `repo:` in the query against the configured repositories. Validate with a Shield build supporting that capability. For #157, `actionlint-named-stdin` checks a separate `-stdin-filename` value as a readable path before `-`. For #171, `src/packs/github/list-phrase-search.mjs` adds a `cli-list-search` branch for one or more balanced double-quoted simple phrases alongside plain words and safe filters such as `in:title`. For #177, `src/packs/github/graphql-file-guidance.mjs` adds `review-api-graphql-file` and `review-api-graphql-input` so `gh api graphql` with `--input` or `@file` keeps Ask while explaining that queries read from a file cannot be checked and offering the inline `-f query='...'` form. Regenerate with `npm run build:pack -- github` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-text-options.test.mjs`. |
| GitHub 0.11.32 | `src/packs/github/build-grouped-searches.mjs` extends published 0.11.31. With a `repository` list, `cli-list-search` also accepts `OR`, `AND` and `NOT` inside one level of parentheses, with plain words and the listed `filters`. Operators outside parentheses stay refused: gh appends `repo:` to the search, and gh 2.75 doesn't group the search first, so one branch would leave the repository. The refusal shows the accepted form. Retained fixtures are unchanged and the independent decisions are in the builder. Regenerate with `node src/packs/github/build-grouped-searches.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-grouped-searches.test.mjs`. |
| GitHub 0.11.31 | `src/packs/github/build-artifact-downloads.mjs` extends published 0.11.30. `gh run download` requires an explicit `OWNER/REPO` and numbered run. The `repository` list is optional and still enforced when set. Destination and artifact checks remain in place. Cases are in `src/packs/github/artifact-download-cases.mjs`. Regenerate with `npm run build:pack -- github` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-artifact-downloads.test.mjs`. |
| GitHub 0.11.30 | `src/packs/github/build-action-settings.mjs` extends published 0.11.29 with `src/packs/github/action-settings.mjs`, which adds the `pull_request_merges`, `pull_request_reviews` and `releases` settings, each `allow` by default or `ask`. The `cli-pr-merge-admin` and `cli-release-clobber` gates ask about `--admin` and `--clobber` with either value; `cli-pull-request-file`, `cli-release-files` and `cli-release-label` ask about local files outside the approved read folders. Other API writes and unmatched MCP tools ask, so `api-pull-review` and `mcp-merge_pull_request` allow those forms by default. The release review now covers `gh release new`. `run-download`, whose destination was already checked, becomes Allow, and text naming the old profiles is removed. 58 retained merges, reviews, releases and artifact downloads become Allow (`actionsNowAllowed`); other retained fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/github/action-setting-cases.mjs`. Regenerate with `node src/packs/github/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-action-settings.test.mjs`. |
| GitHub 0.11.29 | `src/packs/github/build-repository-names.mjs` extends published 0.11.28 so the `repository` setting matches names in any letter case, as GitHub does. `ignoreRepositoryCase` wraps every comparison with the setting in `ignore_case`, which needs Shield 0.92.0 and `ignore-case-selectors-v1`. The gates in `messages` refuse a repository outside the setting; some advised copying the listed spelling even for a different one. They now also say that the user can approve the one request or add the repository to the setting. Five retained letter-case refusals become Allow (`nowAllowed`), two retained workflow starts become Allow (`runsNowAllowed`), other retained fixtures are unchanged, and three case files are added. `src/packs/github/workflow-runs.mjs` puts the review of `gh workflow run` behind the `workflow_runs` setting, `allow` by default or `ask`. `review-workflow-switches` keeps asking about `enable` and `disable`, and the `cli-workflow-run-file` gate about an input that sends a local file (`name=@path`), with either value. `src/packs/github/unlisted-read-access.mjs` adds the opt-in `read_repositories` and `read_all_repositories` settings for `gh api` reads outside the setting. Both are off by default. A gate that refers to an unset setting is inactive, so each scope gate keeps its checks while they are off and has `-read-list` and `-read-all` copies for when they are on. The list holds four entries because a repository root needs two branches for each, beside the eight of `repository`, and a gate accepts 16. An `OWNER/REPO` entry doesn't cover GraphQL: `split` refuses a list that also holds a bare owner. Independent decisions are in `src/packs/github/repository-names-cases.mjs`, `src/packs/github/unlisted-read-cases.mjs` and `src/packs/github/workflow-run-cases.mjs`. Regenerate with `npm run build:pack -- github`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-names.test.mjs`. |
| GitHub 0.11.28 | `src/packs/github/build-allow-by-default.mjs` extends published 0.11.27 to allow the GitHub CLI by default. The 12 `removedGates`, which refused every form they didn't list with the repository setting, are gone. Their repository checks are in `cli-repository`, `cli-repository-required`, `cli-other-target`, `cli-repo-target`, `cli-list-search`, `cli-api-indirect`, the `cli-api-target-*` gates and `cli-graphql-scope`. Named rules (`reviewed`) ask for known risks, `review-api` asks for what `api-read*` doesn't match, and `cli-default` allows the remaining built-in commands; an unknown first word is an extension or alias and asks. Reads across the account ask with the setting. In a gate, `unknown_options: skip` needs `operands: true`, so target checks come in pairs: one reads commands whose options are known, the other scans every word. Retained decisions change by reviewed family, listed with `families` in `src/packs/github/allow-by-default-cases.mjs`, which also holds the independent decisions. MCP and actionlint rules are unchanged. The release is in pack format 2: each rule keeps its Recommended decision and the fixtures keep the Recommended cases. Regenerate with `node src/packs/github/build-allow-by-default.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-allow-by-default.test.mjs`. |
| GitHub 0.11.26 | `src/packs/github/build-repository-maintenance.mjs` adds scoped search, label and issue-transfer rules, the JSON `Accept` header, the `unlisted_reads` setting and help for every command. Its `changedExpectations` map lists the six retained decisions that change. Independent decisions are in `src/packs/github/repository-maintenance-cases.mjs`. Regenerate with `npm run build:pack -- github`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-maintenance.test.mjs`. |
| Node 0.6.13 (pending) | `src/packs/node/build-absolute-scripts.mjs` extends published 0.6.12 so `node-project-script` checks the resolved script path for relative and absolute spellings. It uses Shield's `argument-path-indices-v1` to check operand 0 without treating script arguments as paths. A bounded execution rule checks an existing script and a clean `NODE_OPTIONS` environment so native shell requests can run it; Strict still asks. Codex executable prefixes for all Node and package-manager CLI tools and aliases delegate sandbox approval to Shield without changing command decisions. Independent decisions are in `src/packs/node/absolute-script-cases.mjs`. Regenerate with `npm run build:pack -- node`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-absolute-scripts.test.mjs tests/packs/shared/codex-executable-prefixes.test.mjs`. |
| PHP 0.1.4 (pending) | `src/packs/php/build-risk-review.mjs` extends published 0.1.3 to allow by default. Each tool's `*-review` catch-all, including the PHPUnit, Pest and ParaTest ones, becomes a fallback that allows in Loose and Recommended and asks in Strict; every word that isn't an option must be a path inside the approved read roots, away from protected targets, or it asks (Sail is exempt: its paths are inside the container). The now-redundant `php-artisan-test`, `artisan-test` and `phpunit-focused-files` allowances are removed. Named rules ask in Loose and Recommended and deny in Strict for `composer global`, `self-update`, `exec`, `require`, `create-project`, credential or `--global` `config`, and `--working-dir`/`-d`; PHP inline, standard-input and interactive code; `-c`, `-z` and `-d` settings that load code; `php -S` off loopback; Laravel `--force`, `--env`, `production` and `tinker`; `sail share`; and attached option values that are absolute or start with `~` or `..`. Inline `PHPRC`, `PHP_INI_SCAN_DIR`, `COMPOSER`, `COMPOSER_VENDOR_DIR` and `COMPOSER_BIN_DIR` ask through new `code_variables`; the rules don't check the inherited environment, which Shield can't establish for a pipeline stage. Destructive Artisan rules and `phpunit-outside-vendor` are unchanged. Ask rules use `sequence`, not `prefix`, because a `prefix` Ask loses to a catch-all with a path requirement in Shield 0.87. Retained rows that reviewed change unless listed in `stillReviewed` or `outsideWords` in `src/packs/php/risk-review-cases.mjs`, which also holds the independent decisions. Regenerate with `npm run build:pack -- php`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php-risk-review.test.mjs`. |
| PHP 0.1.2 (pending) | `src/packs/php/build-focused-tests.mjs` extends 0.1.1 with review of `php artisan test` and focused PHPUnit runs of existing project test files. A Composer runner that resolves to a program outside `vendor/` asks. Independent decisions are in `src/packs/php/focused-test-cases.mjs`; path checks run in a test-owned project. Regenerate with `npm run build:pack -- php`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php-focused-tests.test.mjs`. |
| Rust 0.3.0 (pending) | `src/packs/rust/build-action-settings.mjs` extends published 0.2.15 with the `tool_installs` and `package_publishing` settings, Allow by default, and allows `cargo clean`. Cargo's fallback allows, so aliases such as `cargo xtask` and plugins run, with the working folder, words and path options checked. Shield ranks that checked fallback level with an `options` grammar, where Ask wins, and above a `prefix`, so its named reviews are `options` rules. `run`, `test` and `bench` have their own fallback, which leaves the program's arguments alone. Other registries, Git sources, tokens, `yank`, `owner`, `uninstall` and `login` still ask. Regenerate with `npm run build:pack -- rust`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-action-settings.test.mjs`. |
| Rust 0.2.15 | `src/packs/rust/build-output-grants.mjs` extends published 0.2.14 with guidance on `project-build-output`: the Ask tells the agent to offer one `session_grant_propose` batch for repeated runs of a build, naming each exact command. Recommended decisions and fixtures are unchanged, in pack format 2. The guide's example grant is in the builder, and the test runs it through Shield. Explicit-access grants pin the binary's path, arguments and environment assignments but not its contents; legacy `scope` grants pin its contents but don't cover commands with assignments. Regenerate with `node src/packs/rust/build-output-grants.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-output-grants.test.mjs`. |
| Rust 0.2.13 | `src/packs/rust/build-registry-reads.mjs` keeps the decision of `cargo search` and `cargo info` with `--registry crates-io`. Independent decisions are in `src/packs/rust/registry-read-cases.mjs`. Regenerate with `npm run build:pack -- rust`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-registry-reads.test.mjs`. |
| Hub 0.1.31 (pending) | `src/packs/hub/build-auth-relay.mjs` extends 0.1.30 with one rule for `hub mcp auth relay`, which Hub 0.87.0 added and 0.1.30 asked about through its unlisted fallback. It allows the relay in Loose and Recommended and asks in Strict, like `process exec` and `mcp workspace-launch`: run from a shell, it forwards standard input to a Hub-held login's MCP server outside Shield's MCP rules. Reviewed against Hub 0.87.0; its other changes since 0.84.0 need no new decisions. Independent decisions are in `src/packs/hub/auth-relay-cases.mjs`. Regenerate with `npm run build:pack -- hub`; validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-auth-relay.test.mjs`. |
| Hub 0.1.30 | `src/packs/hub/build-report-paths.mjs` extends 0.1.29 with project and configuration path checks for `hub report` and the `report_list` and `report_show` MCP tools, like the trace commands. It also declares the `hub.exe` executable prefix. Reviewed against Hub 0.84.0. Independent decisions are in `src/packs/hub/report-path-cases.mjs`; absolute, protected and linked paths run in a test-owned project. Regenerate with `npm run build:pack -- hub`; validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-report-paths.test.mjs tests/packs/hub/hub-lint.test.mjs`. |
| Hub 0.1.29 | `src/packs/hub/build-lint.mjs` combines offline lint inspection, foreground/background starts and `build-agent-traces.mjs`'s trace reads and retention decisions. Prompt files and project/configuration paths remain checked; cross-project trace reads require review. Independent launch and trace decisions are in `src/packs/hub/foreground-cases.mjs` and `trace-cases.mjs`. Regenerate with `node src/packs/hub/build-lint.mjs`; validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-lint.test.mjs tests/packs/hub/hub-agent-traces.test.mjs`. |
| Serena, Graphify, Repomix, CodeGraphContext | The tool's `src/packs/<name>/inventory.mjs` supplies CLI/MCP identities and native tool names. `src/packs/shared/build-code-tools.mjs` builds the explicitly Allow-all policy for every profile, with independent `code-tool-cases.mjs` decisions. Build each with `npm run build:pack -- <name>`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/code-tools.test.mjs`. Candidates are 0.1.0. |
| Cloudflare 0.1.2 (pending) | `src/packs/cloudflare/build-cf.mjs` extends 0.1.1 with Cloudflare's `cf` CLI, also installed as `cloudflare`, and its package runner forms. Independent decisions are in `src/packs/cloudflare/cf-cases.mjs`. Regenerate with `npm run build:pack -- cloudflare`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare-cf.test.mjs`. |
| Cloudflare | `src/packs/cloudflare/policy.mjs`, factual `src/packs/cloudflare/inventory.mjs` and independent `src/packs/cloudflare/cases.mjs`; regenerate with `node scripts/build-cloudflare-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare-pack.test.mjs`. |
| SSH / remote transfer | `src/packs/ssh/policy.mjs` and independent `src/packs/ssh/cases.mjs`; regenerate with `node scripts/build-ssh-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ssh-pack.test.mjs`. |
| Ansible | `src/packs/ansible/policy.mjs` and independent `src/packs/ansible/cases.mjs`; regenerate with `node scripts/build-ansible-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/ansible-pack.test.mjs`. |
| Apple 0.1.2 (pending) | `src/packs/apple/build-investigation.mjs` extends published 0.1.1 with bounded iPhone logging, device metadata, a simulator app loop, result/coverage reads and signature/binary inspection. `investigation-cases.mjs` independently lists new decisions and retained examples that change; `investigation-guide.md` records the full family sweep and review boundaries. Regenerate with `npm run build:pack -- apple`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/apple-investigation.test.mjs`. |
| Android development | `src/packs/android/policy.mjs` and independent `src/packs/android/cases.mjs` build 0.1.0 with `node scripts/build-android-pack.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/android-pack.test.mjs`. Android 0.1.2 (pending): `src/packs/android/build-device-queries.mjs` extends published 0.1.1 so Loose and Recommended allow an agent's app test loop: native ADB discovery, installs and file transfers checked against approved paths, logs, plain-word device-shell commands that drive and inspect apps, loopback port forwarding, app resets limited to the `app_packages` setting, and AVD listing and launch. Its `changedExpectations` map lists the retained decisions that change. Independent decisions are in `src/packs/android/device-query-cases.mjs`. Regenerate with `npm run build:pack -- android`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/android-device-queries.test.mjs`. |
| Go | `src/packs/go/policy.mjs` and independent `src/packs/go/cases.mjs`; regenerate with `node scripts/build-go-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/go-pack.test.mjs`. |
| PHP / Composer / Laravel | `src/packs/php/policy.mjs` and independent `src/packs/php/cases.mjs`; regenerate with `node scripts/build-php-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php-pack.test.mjs`. |
| Prisma | `src/packs/prisma/policy.mjs` and independent `src/packs/prisma/cases.mjs`; regenerate with `node scripts/build-prisma-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/prisma-pack.test.mjs`. |
| PostgreSQL | `src/packs/postgresql/policy.mjs` and independent `src/packs/postgresql/cases.mjs`; regenerate with `node scripts/build-postgresql-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/postgresql-pack.test.mjs`. |
| AWS CDK / SAM | `src/packs/aws-cdk-sam/policy.mjs` and independent `src/packs/aws-cdk-sam/cases.mjs`; regenerate with `node scripts/build-aws-cdk-sam-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws-cdk-sam-pack.test.mjs`. |
| Python | `src/packs/python/policy.mjs` and `src/packs/python/ecosystem-policy.mjs`, with independent `src/packs/python/cases.mjs` and `src/packs/python/ecosystem-cases.mjs`, cover the interpreter and ecosystem in one pack. Regenerate with `node scripts/build-python-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/python-pack.test.mjs`. |
| Baseline | `src/packs/baseline/build-pgrep.mjs` adds process-listing guidance and locked Shield pack recovery to 0.19.0. Independent expectations are in `src/packs/baseline/pgrep-cases.mjs` and `src/packs/baseline/shield-cases.mjs`. Regenerate with `node scripts/build-baseline-pgrep.mjs`. Validate decisions, signed retention and the current MCP catalog with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-pgrep.test.mjs tests/packs/baseline/baseline-shield.test.mjs` using Shield 0.56.0. |
| Baseline 0.21.0 | `src/packs/baseline/build-sed-expressions.mjs` extends 0.20.0 with literal `sed -e` expressions and checks Shield's pack-filtered MCP inspection. Regenerate with `node scripts/build-baseline-sed-expressions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-sed-expressions.test.mjs tests/packs/baseline/baseline-shield.test.mjs` using Shield 0.57.0 or later. |
| Baseline 0.21.1 | `src/packs/baseline/build-reader-guidance.mjs` updates fallback guidance for `cat`, `head`, `tail` and `wc`. Regenerate with `node scripts/build-baseline-reader-guidance.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-reader-guidance.test.mjs tests/packs/baseline/baseline-shield.test.mjs`. Use Shield 0.60.0 or later to also check loopback curl proxy bypass and the current Codex approval schema. |
| Baseline 0.21.2 | `src/packs/baseline/build-interface-address.mjs` adds the macOS `ipconfig getifaddr` query. Independent expectations are in `src/packs/baseline/interface-address-cases.mjs`. Regenerate with `node scripts/build-baseline-interface-address.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-interface-address.test.mjs`. Use Shield 0.62.0 or later to verify container grep and, on Unix, checked `find -exec` with the exact pack. |
| Baseline 0.21.3 | `src/packs/baseline/build-loopback.mjs` adds IPv6 loopback and current Shield MCP fixtures, and applies `src/packs/baseline/effect-policy.mjs` to check reader paths and reserve approval for identifiable effects. Independent expectations include `src/packs/baseline/effect-cases.mjs`. Regenerate with `node scripts/build-baseline-loopback.mjs 0.21.3` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-loopback-ipv6.test.mjs tests/packs/baseline/baseline-shield.test.mjs`. |
| Baseline 0.21.4 | `src/packs/baseline/build-effects.mjs` extends 0.21.3 with effect-checked `tar` archives from `applyArchivePolicy`, digest readers and `ls -T`/`-D` in `src/packs/baseline/effect-policy.mjs`, and regenerates `cases.json` with the late `grep` value Shield 0.66 models. Independent expectations are in `src/packs/baseline/archive-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-effects.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-effects.test.mjs`. |
| Baseline 0.21.5 | `src/packs/baseline/build-cd.mjs` extends 0.21.4 with `navigate-cd`, which allows `cd` into one approved writable folder from an approved writable folder and asks otherwise. Independent expectations are in `src/packs/baseline/cd-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-cd.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-cd.test.mjs`. |
| Baseline 0.21.6 | `src/packs/baseline/build-session-modes.mjs` extends 0.21.5 with Shield's `session_mode_show` and `session_mode_set` tools on matching connections. Independent expectations are `shieldSessionModeCases` in `src/packs/baseline/shield-cases.mjs`. Regenerate with `node scripts/build-baseline-session-modes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-session-modes.test.mjs tests/packs/baseline/baseline-shield.test.mjs` using Shield 0.69.0 or later. |
| Baseline 0.21.7 | `src/packs/baseline/build-web-search.mjs` extends 0.21.6 with `web-search`, which allows web searches in Loose and Recommended and asks in Strict. Independent expectations are in `src/packs/baseline/web-search-cases.mjs`; `cases.json` changes only the two Recommended `grep` reads Shield 0.70.2 allows through the read rule. Regenerate with `node scripts/build-baseline-web-search.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-web-search.test.mjs` using Shield 0.70.2 or later. |
| Baseline 0.21.9 | `src/packs/baseline/build-uuidgen.mjs` extends 0.21.8 with `uuidgen` and `uuidgen-header`, which allow uuidgen's output-only forms in every profile; operands and other options stay unclassified. Independent expectations are in `src/packs/baseline/uuidgen-cases.mjs`. Regenerate with `node scripts/build-baseline-uuidgen.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-uuidgen.test.mjs`. |
| Baseline 0.21.12 | `src/packs/baseline/build-shield-policy-edits.mjs` uses `path-reaches-v1` to review modeled writes and removals of Shield project policy sources. Independent expectations in `src/packs/baseline/shield-policy-edit-cases.mjs` include read-only Gate requests. Regenerate with `node scripts/build-baseline-shield-policy-edits.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shield-policy-edits.test.mjs tests/registry/path-reaches-schema.test.mjs`. |
| Baseline 0.21.13 | `src/packs/baseline/build-shell-syntax-check.mjs` extends 0.21.12 with `shell-syntax-check` and `bash-syntax-check-options`, which allow `bash`/`sh`/`zsh -n SCRIPT` in every profile when the one script is inside the read roots and outside credential folders; bash may also take `-o posix` and `-O extglob`. With `-n`, bash 3.2 and 5.3, zsh 5.9 and dash ran neither the script nor `BASH_ENV`, `ENV`, `ZDOTDIR` or login startup files. The operand may not start with `-` or `+`, so `+n` cannot clear noexec and stdin is never the script; `-c`, `-i`, extra operands and other options keep their previous decision. Independent expectations are in `src/packs/baseline/shell-syntax-check-cases.mjs`; path checks run in a test-owned project. Regenerate with `node scripts/build-baseline-shell-syntax-check.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shell-syntax-check.test.mjs`. |
| Baseline 0.21.17 | `src/packs/baseline/build-patch-prepare.mjs` extends 0.21.16 with `shield-mcp-patch-prepare`, which allows Shield 0.81.0's read-only `patch_prepare` on matching Shield connections in every profile; unverified connections still ask. Independent expectations are `shieldPatchPrepareCases` in `src/packs/baseline/shield-cases.mjs`. Regenerate with `node scripts/build-baseline-patch-prepare.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-patch-prepare.test.mjs tests/packs/baseline/baseline-shield.test.mjs` using Shield 0.81.0 or later. |
| Baseline 0.21.14 | `src/packs/baseline/build-jq-data-files.mjs` allows checked jq data-file bindings and includes Shield 0.78.0 proposal replacement fixtures. Program files, modules, environment access and applying policy replacements still require approval. Independent expectations are in `src/packs/baseline/jq-data-file-cases.mjs` and `src/packs/baseline/shield-cases.mjs`. Regenerate with `node scripts/build-baseline-jq-data-files.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-jq-data-files.test.mjs tests/packs/baseline/baseline-shield.test.mjs` using Shield 0.78.0 or later. |
| Git | `node scripts/build-git-allow-by-default.mjs 0.12.3` extends the project-scoped repository selectors from `git log` to `git ls-tree`. Independent decisions are in `src/packs/git/repository-path-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-repository-paths.test.mjs`. |
| Git archive output | `node scripts/build-git-allow-by-default.mjs 0.12.5` replaces the `archive -o` review with preconditions that check each destination against the write roots, and declares `--git-dir` as a selector and `--work-tree` as `unchanged` directory options. Independent decisions are in `src/packs/git/archive-output-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-archive-output.test.mjs`. |
| Git version control | `node scripts/build-git-allow-by-default.mjs 0.13.0` allows `commit --amend`, plain `push` and leased pushes of named branches other than `main` or `master` outside Strict, matching Gate 0.2.15. Independent decisions are in `src/packs/git/version-control-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-version-control.test.mjs`. |
| Git diff repository paths | `node scripts/build-git-allow-by-default.mjs 0.13.2` gives `git diff` the in-project `--git-dir`/`--work-tree` check that `log` and `ls-tree` have, with a Git-file review and forbidden `--ext-diff`, `--textconv`, `--output`, `--no-index` and `--contents`. Independent decisions are in `src/packs/git/repository-path-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-diff-repository-paths.test.mjs`. |
| Git merge-tree prefix | `node scripts/build-git-allow-by-default.mjs 0.13.5` adds `merge-tree-codex-prefix`, which copies the grammar and decision of `form-73-merge-tree` without its invocation group and exports the Codex prefix `git merge-tree`; decisions don't change. Since Git 2.38 merge-tree writes objects by default, which Codex's sandbox refuses, so Codex asked after Shield allowed it. The command set's general allowance covers other merge-tree forms, so the prefix reaches them too. Independent decisions are in `src/packs/git/merge-tree-prefix-cases.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-merge-tree-prefix.test.mjs`. |
| Git remote-tracking ref deletion | `node scripts/build-git-allow-by-default.mjs 0.13.4` allows `update-ref --no-deref -d refs/remotes/REMOTE/BRANCH FULL-OID` (either flag order) outside Strict, like `fetch --prune`, and replaces the "May discard uncommitted work" reason on `delete-ref`, `replace-ref-destruction` and `reflog-destruction`. Independent decisions are in `src/packs/git/remote-ref-deletion-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-remote-ref-deletion.test.mjs`. |
| Git Gate stash | `node scripts/build-git-allow-by-default.mjs 0.13.3` adds `gate-public-stash-apply`, which exports the Codex prefix `git --git-dir=.gate/repos/public/.git --work-tree=. stash apply` and asks for anything beyond one stash reference and `--index`/`--quiet` from the project root, plus a Git-file review. Independent decisions are in `src/packs/git/gate-stash-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-gate-stash.test.mjs`. |
| Git Gate rebase | `node scripts/build-git-allow-by-default.mjs 0.12.4` adds the Codex prefix for `git -C .gate/repos/public rebase --onto`. Independent decisions are in `src/packs/git/gate-rebase-cases.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-gate-rebase.test.mjs`. |
| Node | `src/packs/node/build-ecosystem.mjs` extends frozen 0.5.1 into one JavaScript ecosystem pack. Policy and independent expectations are in `src/packs/node/ecosystem-policy.mjs` and `src/packs/node/ecosystem-cases.mjs`; Playwright/browser QA uses `src/packs/node/playwright-policy.mjs` and `src/packs/node/playwright-cases.mjs`. Validate the affected batch with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-playwright.test.mjs` and the combined candidate with `tests/packs/node/node-ecosystem.test.mjs`. Historical builders remain dependencies of their own releases. |
| Node host tests | `src/packs/node/build-host-tests.mjs` extends 0.6.0 with the reviewed `host_node_tests` setting and Codex prefix. Regenerate with `node scripts/build-node-host-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-host-tests.test.mjs` using Shield with `project-node-tests-v1`. |
| Node project tests | `src/packs/node/build-project-tests.mjs` extends 0.6.1 with separate project test execution and Codex host settings. Regenerate with `node scripts/build-node-project-tests.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-project-tests.test.mjs` using Shield with `trust-execution-v1`. |
| Node package previews | `src/packs/node/build-pack-preview.mjs` extends 0.6.2 with offline, script-free npm package previews. Independent decisions live in `src/packs/node/pack-preview-cases.mjs`. Regenerate with `node scripts/build-node-pack-preview.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-pack-preview.test.mjs`. |
| Rust 0.2.5 | `src/packs/rust/build-review-reasons.mjs` extends 0.2.4 with a reason for each review and routine `cargo info`/`cargo search` registry reads. Expected decisions are in the builder's request table. Regenerate with `node scripts/build-rust-review-reasons.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-review-reasons.test.mjs`. |
| Rust 0.2.8 | `src/packs/rust/build-build-output.mjs` extends 0.2.7 with `project-build-output`, which asks before running a relative `target/debug/*` or `target/release/*` binary from an approved writable folder. Independent expectations are in `src/packs/rust/build-output-cases.mjs`; symlink and package-folder checks run in a test-owned project. Regenerate with `node scripts/build-rust-build-output.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-build-output.test.mjs`. |
| Rust 0.2.11 | `src/packs/rust/build-nextest-inspect.mjs` extends 0.2.10 with read-only `cargo nextest --version`/`--help` and `show-config version` rules for every Cargo route. Independent expectations are in `src/packs/rust/nextest-inspect-cases.mjs`. Regenerate with `node scripts/build-rust-nextest-inspect.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-nextest-inspect.test.mjs`. |
| Rust | `src/packs/rust/build-nextest.mjs` extends the signed Rust baseline with shared Nextest run grammars and bounded backtrace settings. Expected decisions live in `src/packs/rust/nextest-cases.mjs`. Regenerate with `node scripts/build-rust-nextest.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-nextest.test.mjs`. Use a Shield build with `risk-token-exceptions-v1`. Installed Claude/Codex executable discovery acceptance lives in Shield's `adapters/sdk-tests/rust-executable-native.test.mjs`. |
| AWS | `src/packs/shared/build-reviewed-profiles.mjs` and `src/packs/shared/build-reviewed-profile-cases.mjs` |
| AWS 0.2.2 | `src/packs/aws/build-codex-prefix.mjs` extends 0.2.1 with Codex prefixes `aws SERVICE` for every service in the factual `src/packs/aws/cli-services.mjs` (aws-cli v2 service models plus the CLI's renamed and added commands), so Codex stops asking for network access on the AWS commands Shield allows. A prefix needs a word after the executable and must start with its rule's literal argument prefix, so the copies `service-help-codex-host-N` of `service-help` match `aws SERVICE help` for 32 services each (Shield refuses 64 alternatives in a prefix position) and export them. They are on by default; `codex_host_aws_cli: disabled` turns them off. No decision changes. Independent expectations are in `src/packs/aws/codex-prefix-cases.mjs`; the test compares other AWS forms with 0.2.1. Regenerate with `node scripts/build-aws-codex-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-codex-prefix.test.mjs`. |
| AWS 0.2.4 | `src/packs/aws/build-read-only-profiles.mjs` extends 0.2.3 with two profile lists. `allowed_profiles` (issue #90) adds the `allowed-profiles` gates: CLI commands that reach an account must name a listed `--profile`, and bound MCP API calls need one reviewed connector profile from the list. `blocked_profiles` still wins when a profile is on both lists. `read_only_profiles` adds a `read-only-*` copy of each data and exposure rule, plus `ddb-select` and `logs start-query`. The copy allows the read in Loose and Recommended when every `--profile` names a listed profile, and Strict keeps Ask. Commands with `--endpoint-url`, `--ca-bundle` or `--no-verify-ssl` keep their decision, as do the consuming reads `sqs receive-message`, `stepfunctions get-activity-task` and `qconnect get-next-message`. It retains the 0.2.3 policy, fixtures and Codex executable prefix. Independent expectations are in `src/packs/aws/read-only-profile-cases.mjs`. Regenerate with `npm run build:pack -- aws` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-read-only-profiles.test.mjs`. |
| Box, Gate, Testrun | `src/packs/shared/build-current-tool-packs.mjs` and `src/packs/shared/current-tool-cases.mjs` extend frozen sources; the builder accepts a tool selection. Gate's single-approval decisions are `gateOneApproval`, `requireOneApproval` and `setupApprovalGate` in the builder, its everyday version control is `gateVersionControlIds` with independent fixtures in `src/packs/gate/version-control-cases.mjs`, and its checked `merge`, `rebase` and `branch fast-forward` are `gateIntegration` with independent fixtures in `src/packs/gate/integration-cases.mjs`; regenerate with `node scripts/build-current-tool-packs.mjs gate` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/current-tool-packs.test.mjs tests/packs/gate/gate-project-guidance.test.mjs`. Testrun's allow-by-default policy is in `src/packs/testrun/trusted-policy.mjs`, its host-file checks in `src/packs/testrun/host-paths.mjs` and its independent fixtures in `src/packs/testrun/trusted-cases.mjs`. |
| Hub | `src/packs/hub/policy.mjs` and independent `src/packs/hub/cases.mjs`; regenerate with `node scripts/build-hub-pack.mjs`; select a source build in focused tests with `--hub /absolute/path/to/hub` |
| Hub 0.1.28 | `src/packs/hub/build-tool-permissions.mjs` adds an agent-neutral `permissions` Allow for all 124 Hub MCP tools: the 123 of Hub's current catalog and the retained `agent_run_relay`, taken from the pack's own `mcp-unlisted` exclusion list. It also allows the read-only `report_list` and `report_show` by name in every profile, which the fallback asked about outside Loose, and reviews the matching `hub report` CLI: `list`, `show` and the `delete`/`prune` previews are allowed, and `--yes` removal is allowed except in Strict, which asks. Their decisions are in a new `cases-7.json`. Neither Claude Code nor Codex prompts, and Shield's per-call policy decides, keeping its Asks and the strict refusals of discarding or forgetting `workspace_remove` calls. It retains the 0.1.27 policy, fixtures and Codex executable prefix otherwise. The installed MCP catalog and CLI help checks (`--hub`, or `hub` on `PATH` for the catalog) live in this test and compare Hub with this inventory. Regenerate with `npm run build:pack -- hub` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hub/hub-tool-permissions.test.mjs`. It requires Shield 0.82.0, the first release that admits more than 64 tool permissions. |
| Hub 0.1.26 | `src/packs/hub/build-command-prefixes.mjs` extends 0.1.25 with opt-in Codex CLI prefixes, checked `process exec --all-workspaces` previews, and approval for running a program across workspaces. Independent expectations in `src/packs/hub/command-prefix-cases.mjs` include `agent_run` and the retained `agent_run_relay`. Regenerate with `node scripts/build-hub-command-prefixes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub tests/packs/hub/hub-command-prefixes.test.mjs`. |
| Gate 0.2.24 (pending) | `src/packs/gate/build-short-project.mjs` extends 0.2.23 for Gate 0.41.0. It adds the leading `-C <folder>` shorthand to every grammar that reads `--project` before the operation and checks its folder the same way, with `-short` twins for preconditions that require `--project`; `-C` after the operation keeps commit's and switch's meaning. Rebase's new `--autostash` (MCP `autostash`) needs no rule change: it decides as the rebase does. `src/packs/gate/local-changes.mjs` then allows, in Loose and Recommended, discard, `rm`, `add --force`, forced branch removal, session removal and worktree removal (including `-f`/`--force`, which now count as discard) when the working folder, project and worktree are approved writable paths; otherwise the 0.2.23 decision applies, and Strict keeps it. Remote changes keep their review. Independent decisions are in `src/packs/gate/short-project-cases.mjs` and `src/packs/gate/local-change-cases.mjs`, with the reviewed retained changes. Regenerate with `npm run build:pack -- gate`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-short-project.test.mjs`. |
| Gate 0.2.23 | `src/packs/gate/build-main-checkout-reads.mjs` extends 0.2.22 so status, listing and preview tools can inspect a verified main checkout from its Hub workspace. Independent decisions are in `src/packs/gate/main-checkout-cases.mjs`; they cover unverified folders, and Shield's own tests cover the verified relationship. Regenerate with `npm run build:pack -- gate`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-main-checkout.test.mjs`. |
| Gate 0.2.22 | `src/packs/gate/build-tracked-removal.mjs` covers Gate 0.39.0's tracked removal. It asks before deleting working files, allows index-only removals in approved writable projects, and refuses forms whose option structure cannot be verified. It retains the 0.2.21 policy, fixtures, tool permissions and executable prefix. Independent expectations in `src/packs/gate/tracked-removal-cases.mjs` cover removal, inferred remotes, branch removal, recovery and bundled documentation. Regenerate with `npm run build:pack -- gate` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tracked-removal.test.mjs`. |
| Gate 0.2.21 | `src/packs/gate/build-tool-permissions.mjs` adds an agent-neutral `permissions` map for all 66 Gate MCP tools the pack reviews, taken from its own `mcp-unlisted` exclusion list, including the retained `gate_docs_*` aliases. Each is a native Allow, except that `session_remove`, `remote_set_url`, `remote_rename` and `remote_remove`, which Strict refuses on every call, are a native Deny in Strict. Shield's per-call policy decides everything else. It retains the 0.2.20 policy, fixtures and Codex executable prefix. Regenerate with `node src/packs/gate/build-tool-permissions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-tool-permissions.test.mjs`. It requires Shield 0.82.0, the first release that admits more than 64 tool permissions. |
| Gate 0.2.19 | `src/packs/gate/build-config-paths.mjs` checks explicit CLI `--config` and MCP `config` reads against approved roots and protected paths. Independent expectations are in `src/packs/gate/config-path-cases.mjs`. Regenerate with `node scripts/build-gate-config-paths.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/gate/gate-config-paths.test.mjs`. |
| GitHub 0.11.9 | `src/packs/github/build-actionlint.mjs` extends 0.11.8 with actionlint rules and `repository-job-log`, which allows `--allow-escape-sequences` only on a configured repository's numeric job log endpoint outside Strict. For actionlint, each argv token is matched separately because option grammars cannot declare Go-style single-dash names; operands and separate option values are path-checked. Independent expectations are in `src/packs/github/actionlint-cases.mjs` and `src/packs/github/job-logs-cases.mjs`; actionlint path checks run in a test-owned project. Regenerate with `node scripts/build-github-actionlint.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-actionlint.test.mjs`. |
| Node 0.6.11 | `src/packs/node/build-unlisted-review.mjs` extends 0.6.10 with regular Ask twins of the fallbacks for unlisted package-manager commands: `npm-unlisted-review`, `manager-unlisted-review`, `corepack-npm-npm-unlisted-review` and `corepack-pnpm-manager-unlisted-review`. Fallbacks yield only to regular rules, so Baseline's `shared-review-npm` and `unclassified-argv` fallbacks used to tie with the pack's fallbacks and turn its Ask into Deny. The twins accept any arguments: any narrower grammar ranks with the pack's specific rules and overrides them. So the twins also decide directory-option forms as written, and Shield no longer retries them without the option: Deny becomes Ask with Baseline, and without Baseline a listed form such as `yarn --cwd DIR install` asks where 0.6.10 allowed it; the retained `yarn-cwd-node-yarn-version-*` fixtures change to Ask for that reason. Independent expectations are in `src/packs/node/unlisted-review-cases.mjs`; the test also checks them with Baseline and compares listed forms with 0.6.10. Regenerate with `node scripts/build-node-unlisted-review.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-unlisted-review.test.mjs`. |
| Node 0.6.10 | `src/packs/node/build-commitlint-cwd.mjs` extends 0.6.9 with `ecosystem-{direct,manager}-commitlint-cwd[-short]`. They allow Commitlint `--cwd`/`-d` with a literal in-project, unprotected folder, only with absolute `--config` and `--edit` paths, checked as in 0.6.5, plus history bounds and display flags. Matching `except_options` exempt these forms from the `-effects` risk tokens, and `-project-0` now forbids the folder options so it never checks paths from the wrong folder. A relative configuration still asks, because Commitlint resolves it against the folder. Independent expectations are in `src/packs/node/commitlint-cwd-cases.mjs` and the test's real project layout. Regenerate with `node scripts/build-node-commitlint-cwd.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-cwd.test.mjs`. |
| Node 0.6.9 | `src/packs/node/build-turbo-preview.mjs` extends 0.6.8 with `turbo-run-{graph,dry,dry-flag}-preview-N` rules for `yarn`/`pnpm turbo run`. They take 1–6 task names in the fixed prefix and no operands, so no word can follow `--graph` as an output file. A bare `--graph` and `--dry`/`--dry=text|json` with a `--cache` value giving `remote:` no access are allowed in Loose and Recommended and ask in Strict. Git filters, other flags and environment that swaps the binary or writes files keep review. Independent expectations are in `src/packs/node/turbo-preview-cases.mjs`. Regenerate with `node scripts/build-node-turbo-preview.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-turbo-preview.test.mjs`. |
| Node 0.6.8 | `src/packs/node/build-yarn-node-version.mjs` extends 0.6.7 with `yarn-node-version`, which gives `yarn node --version`/`-v` from inside the project the decision of the 0.5.1 `yarn --cwd DIR node --version` rules: Allow in Loose and Recommended, Ask in Strict. Independent expectations are in `src/packs/node/yarn-node-version-cases.mjs`. Regenerate with `node scripts/build-node-yarn-node-version.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-yarn-node-version.test.mjs`. |
| GitHub 0.11.24 | `src/packs/github/build-api-prefix.mjs` extends 0.11.23 by exporting the Codex prefix `gh api` from `repository-rest-read-0`, which allows in every profile with the repository setting, so Codex stops asking for network access on the `gh api` calls Shield allows. Shield can't attach a prefix to `graphql-read-0`, whose GraphQL predicates a prefix can't represent. A Codex prefix is literal, so it covers every `gh api` call; the `gh api` forms Shield asks about are refused in Codex with a one-time approval route. No decision changes. Independent expectations are in `src/packs/github/api-prefix-cases.mjs`; the test compares other `gh api` forms with 0.11.23. Regenerate with `node scripts/build-github-api-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-api-prefix.test.mjs`. |
| Workbench 0.4.1, Testrun 0.2.19, Hub 0.1.25, Gate 0.2.18 | `src/packs/shared/build-codex-host-access.mjs` gives each pack an opt-in Codex host-access setting, like Docker's `codex_host_docker_version`: `codex_host_workbench_capture` (`workbench page screenshot`/`sheet`/`snapshot`/`console`/`check`/`inspect`/`compare`, `image list`), `codex_host_testrun_browser` (`testrun browser connect`/`disconnect`/`cancel`/`status`/`list`/`doctor`, `observe`), `codex_host_hub_inspection` (`hub workspace list`/`show`, `task show`/`history`, `task step list`/`next`) and `codex_host_gate_status` (`gate status`, `gate diff`). Each exporting rule is an appended copy of an allowing rule, active only with the setting, with literal executables including `~/.local/bin`; no decision changes, and Shield refuses an Ask under a published prefix in Codex. Independent expectations are in `src/packs/shared/codex-host-access-cases.mjs`; the test compares every row with the previous version and checks the per-user installs. Regenerate with `node scripts/build-codex-host-access.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/codex-host-access.test.mjs`. |
| GitHub 0.11.23 | `src/packs/github/build-codex-prefixes.mjs` extends 0.11.22 with Codex prefixes for the `gh` commands Shield allows in Recommended that need the network, so Codex stops asking for network access after Shield allowed them. Reads and `release download` export from their own rules (`prefixes`); writes to GitHub export from copies active only with the repository setting (`scopedCopies`), like `issue-comment`. Codex runs any command under a prefix outside its sandbox and Shield refuses an Ask there instead of letting Codex prompt, so `gh api` exports none; `excluded` gives each remaining allowing rule's reason, and the test fails for an allowing rule that is in neither list. No decision changes. Independent expectations are in `src/packs/github/codex-prefix-cases.mjs`; the test also compares nearby forms with 0.11.22. Regenerate with `node scripts/build-github-codex-prefixes.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-codex-prefixes.test.mjs`. |
| GitHub 0.11.22 | `src/packs/github/build-run-download-all.mjs` supports extracting all artifacts from one numbered run in a listed repository, into an explicit approved destination or an approved writable subfolder used as the working directory. Every profile asks before extraction. Independent expectations are in `src/packs/github/run-download-all-cases.mjs`. Regenerate with `node scripts/build-github-run-download-all.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-run-download-all.test.mjs`. |
| GitHub 0.11.21 | `src/packs/github/build-delete-label-reason.mjs` extends 0.11.20 by moving the GraphQL `deleteLabel` root field from `graphql-mutation-destructive` into `graphql-mutation-delete-label`. The new rule has the same selection grammar and decisions, and a reason that names the label deletion. Mixed operations still take the strictest matching rule, so no decision changes. Independent expectations are in `src/packs/github/delete-label-reason-cases.mjs`. Regenerate with `node scripts/build-github-delete-label-reason.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-delete-label-reason.test.mjs`. |
| GitHub 0.11.20 | `src/packs/github/build-search-qualifiers.mjs` extends 0.11.19 so the `cli-scope` list branch accepts a reviewed list of qualifiers that only filter the listed repository (`label:`, `in:`, `is:`, `state:`, `author:`, `assignee:` and others, optionally negated) beside plain words, and keeps refusing `repo:`, `org:`, `user:`, `owner:`, unknown or capitalized names and quoted values. Independent expectations are in `src/packs/github/search-qualifier-cases.mjs`. Regenerate with `node scripts/build-github-search-qualifiers.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-search-qualifiers.test.mjs`. |
| GitHub 0.11.19 | `src/packs/github/build-search-words.mjs` extends 0.11.18 so the `cli-scope` list branch accepts lowercase `not` and `and` in `--search`/`-S` and refuses only uppercase `AND`/`NOT` and `or` in any case, and updates the scope guidance to match. Independent expectations are in `src/packs/github/search-word-cases.mjs`. Regenerate with `node scripts/build-github-search-words.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-search-words.test.mjs`. |
| GitHub 0.11.18 | `src/packs/github/build-view-expressions.mjs` extends 0.11.17 by declaring `-q`, `--jq`, `-t` and `--template` in the `cli-view-scope` option branches, so output expressions on scoped `issue`/`pr` views and `pr diff`/`checks` are parsed as option values instead of being checked as repository selectors. Independent expectations are in `src/packs/github/view-expression-cases.mjs`. Regenerate with `node scripts/build-github-view-expressions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-view-expressions.test.mjs`. |
| GitHub 0.11.17 | `src/packs/github/build-issue-comment-prefix.mjs` extends 0.11.16 with `issue-comment`, a copy of `issue-pr-change` for `gh issue comment` that is active only with the repository setting and exports the Codex prefix `['gh', 'issue', 'comment']` where it allows. Independent expectations, including where the rule applies, are in `src/packs/github/issue-comment-prefix-cases.mjs`. Regenerate with `node scripts/build-github-issue-comment-prefix.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-issue-comment-prefix.test.mjs`. |
| GitHub 0.11.16 | `src/packs/github/build-rest-write-reasons.mjs` extends 0.11.15 with `repository-pull-review-submit` and `repository-branch-delete`, which keep REST review submissions and branch deletions in listed repositories at Ask in every profile with reasons that name their effects instead of the generic `review-api` reason. Independent expectations, including the rule whose reason applies, are in `src/packs/github/rest-write-reason-cases.mjs`. Regenerate with `node scripts/build-github-rest-write-reasons.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-rest-write-reasons.test.mjs`. |
| GitHub | `src/packs/github/build-graphql-pack.mjs` and `src/packs/github/build-graphql-cases.mjs` |
| Workbench | `src/packs/workbench/policy.mjs` and independent `src/packs/workbench/cases.mjs`; regenerate with `node scripts/build-workbench-pack.mjs`. Image path checks require Shield 0.55.0 with `field-path-arrays-v1`. Validate with `npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench tests/packs/workbench/workbench-pack.test.mjs`. |
| Workbench 0.4.3 | `src/packs/workbench/build-tool-permissions.mjs` replaces the Claude-only `image_edit` Allow with an agent-neutral `permissions` Allow for every Workbench MCP tool, taken from the `tools` inventory in `src/packs/workbench/policy.mjs` plus Workbench 0.26's `page_resolve`, so neither Claude Code nor Codex prompts and Shield's per-call policy decides. It retains the 0.4.2 policy and fixtures. Regenerate with `node scripts/build-workbench-tool-permissions.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-tool-permissions.test.mjs`. It requires Shield 0.81.0, the first release with `mcp-tool-permissions-v1`. |
| Workbench 0.4.2 | `src/packs/workbench/build-claude-mcp.mjs` adds an exact Claude Allow for `image_edit` and retains the 0.4.1 policy and fixtures. Regenerate with `node scripts/build-workbench-claude-mcp.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/workbench/workbench-claude-mcp.test.mjs`. It requires Shield 0.79.0, the first release with `claude-mcp-permissions-v1`. |
| Testrun 0.3.2 (pending) | `src/packs/testrun/build-self-update.mjs` extends published 0.3.1 for Testrun 0.32.0 by asking before `testrun update` downloads and replaces the installed binary and bundled resources across standard, per-user and configured Windows installations, while allowing `--check`, `--help` and `-h`. Independent decisions are in `src/packs/testrun/self-update-cases.mjs`. Regenerate with `npm run build:pack -- testrun` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/self-update.test.mjs`. |
| Testrun 0.3.1 | `src/packs/testrun/build-terminal-recordings.mjs` adds read checks for `snapshot render` recordings to published 0.3.0. CLI and MCP observations use existing private evidence storage. Regenerate with `node src/packs/testrun/build-terminal-recordings.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/terminal-recordings.test.mjs`. |
| Testrun 0.3.0 | `src/packs/testrun/build-action-settings.mjs` extends published 0.2.26 with the `program_connections`, `suite_runs` and `snapshot_updates` settings, Allow by default, from the CLI and over MCP. A suite run that updates snapshots asks when either `suite_runs` or `snapshot_updates` is `ask`. New gates check the root, goals, configuration and report folder of `suite run` and `snapshot accept` against the approved folders with either value. Goal saves still ask. Independent decisions are in `src/packs/testrun/action-setting-cases.mjs`. Regenerate with `node src/packs/testrun/build-action-settings.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/action-settings.test.mjs`. |
| Testrun 0.2.26 | `src/packs/testrun/build-install-paths.mjs` extends published 0.2.25 for Testrun 0.27.0, whose `app_install` accepts a `paths` array. The new `path-app_install-paths` rule checks every entry against the approved read roots with `each: ''`, so no bound on the array's length is needed; 0.2.25 allowed any `paths`. `app install` already checks every operand. ID arrays and the application names in `project_show` `projects` name no host files. Other rules and retained fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/testrun/install-paths-cases.mjs`. Regenerate with `node src/packs/testrun/build-install-paths.mjs`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/install-paths.test.mjs`. |
| Testrun 0.2.25 | `src/packs/testrun/build-program-input.mjs` extends published 0.2.24 with a `program_input` choice setting (`allow` or `ask`, default `allow`) and puts the `program-act` reviews (`cli-testrun-program-act`, `local-cli-testrun-program-act`, `home-cli-testrun-program-act` and `mcp-program-act`) behind `program_input: ask`, so by default `act` on a `command:`, `terminal:` or `mcp:` target is Allow: QA of a CLI drives it through those targets. Connecting the program, goal saves, `suite run` and `snapshot accept` keep their reviews with either value, and host-file checks in `act` are unchanged. The nine retained fixtures that expected the reviews unconditionally are replaced by independent decisions for the default, `allow` and `ask` in `src/packs/testrun/program-input-cases.mjs`. Regenerate with `npm run build:pack -- testrun`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-input.test.mjs`. |
| Testrun 0.2.24 | `src/packs/testrun/build-program-help.mjs` extends published 0.2.23 so `--help` and `-h` are Allow for the commands that run programs, in pack format 2 with the Recommended decisions and cases. `suite run` and `snapshot accept` keep their prefix reviews and gain a help Allow that outranks them with any other options, known or not (`unknown_options: skip`); the `connect --kind`, `act --target` and `disconnect --save-goal` reviews are option grammars that an added Allow cannot outrank, so they exclude a help flag. A help flag after `--` keeps the review. Other rules and retained fixtures are unchanged, and one case file is added. Independent decisions are in `src/packs/testrun/program-help-cases.mjs`. Regenerate with `npm run build:pack -- testrun`; validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-help.test.mjs`. |
| Testrun 0.2.22 | `src/packs/testrun/build-setup-project.mjs` extends 0.2.21 with checks on the `--project` folder of Testrun 0.22's `setup` and `mcp setup`: write roots for applying setup, read roots for `--dry-run`, Ask outside them in every profile, for the bare, Windows-variable and per-user executables. Independent cases are in `src/packs/testrun/setup-cases.mjs`. Regenerate with `npm run build:pack -- testrun` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/setup-project.test.mjs`. |
| Testrun 0.2.21 | `src/packs/testrun/build-tool-permissions.mjs` adds an agent-neutral `permissions` Allow for all 81 Testrun MCP tools: the 78 of Testrun 0.22 and the retained `testrun_docs_*` aliases, taken from the pack's own `mcp-unlisted` exclusion list. Neither Claude Code nor Codex prompts, and Shield's per-call policy decides, keeping its Asks for program targets, suites, snapshot acceptance and host files. It retains the 0.2.20 policy and fixtures. Regenerate with `npm run build:pack -- testrun` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/testrun-tool-permissions.test.mjs`. It requires Shield 0.82.0, the first release that admits more than 64 tool permissions. |
| Testrun 0.2.20 | `src/packs/testrun/build-program-targets.mjs` extends 0.2.19 with review for Testrun 0.22's command, terminal and MCP program connections and inputs, `suite run`, `snapshot accept` and goal saves, in every profile. Independent cases are in `src/packs/testrun/program-cases.mjs`. Regenerate with `node src/packs/testrun/build-program-targets.mjs` and validate with `npm test -- --shield /absolute/path/to/shield tests/packs/testrun/program-targets.test.mjs`. |
| Java / JVM, Maven and Gradle | `src/packs/java/policy.mjs` and independent `src/packs/java/cases.mjs`; regenerate with `node scripts/build-java-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/java-pack.test.mjs`. |
| Bun | `src/packs/bun/policy.mjs` and independent `src/packs/bun/cases.mjs`; regenerate with `node scripts/build-bun-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/bun-pack.test.mjs`. |
| SQLite | `src/packs/sqlite/policy.mjs` and independent `src/packs/sqlite/cases.mjs`; regenerate with `node scripts/build-sqlite-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/sqlite-pack.test.mjs`. |
| OpenSearch / Elasticsearch | `src/packs/opensearch-elasticsearch/policy.mjs` and independent `src/packs/opensearch-elasticsearch/cases.mjs`; regenerate with `node scripts/build-search-pack.mjs`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/search-pack.test.mjs`. |
| Doppler | `src/packs/doppler/policy.mjs`, the reviewed MCP inventory in `src/packs/doppler/mcp.mjs` and independent `src/packs/doppler/cases.mjs`; regenerate with `node scripts/build-doppler-pack.mjs` |
| 1Password | `src/packs/1password/policy.mjs` and independent `src/packs/1password/cases.mjs`; regenerate with `node scripts/build-onepassword-pack.mjs` |
| Terraform, OpenTofu | `src/packs/iac/policy.mjs` and independent `src/packs/iac/cases.mjs`; regenerate both with `node scripts/build-iac-packs.mjs`, or pass `terraform` or `opentofu` to select one. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/iac-packs.test.mjs`. |
| Hetzner Cloud (`hcloud`) | `src/packs/hcloud/policy.mjs`, factual `src/packs/hcloud/inventory.mjs` and independent `src/packs/hcloud/cases.mjs`; regenerate with `npm run build:pack -- hcloud`. Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/hcloud-pack.test.mjs`. |

Read each builder's imports and destination before running it. Shared builders
may generate several packs. Historical builders remain dependencies and
reproducibility evidence; running all generators is not a release prerequisite.
Prefer extending an applicable maintained builder with explicit destinations
over adding a script for each patch release.

With Shield 0.61.0 or later, the Baseline tests also check both approval ID forms
in the Claude and Codex MCP catalogs and preserve Ask for those forms in every
profile.

For example, regenerate the maintained Box recipe with:

```sh
npm run build:pack -- box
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

Docker 0.3.1 requires Shield 0.88.0 and uses general execution trust without
a reviewed digest. Reads inside containers follow ordinary program rules;
Shield does not query Docker or verify container mounts. Preserve the context and env-file requirements
when extending its trusted exec rules. Docker 0.1.0 to 0.3.0 and Supabase
0.1.2 to 0.2.0 relied on capabilities Shield 0.88.0 removed and were withdrawn
(see [Withdrawing releases](#withdrawing-releases)). No CLI or MCP form is
retired by these compatibility migrations; existing three-feature-release
retention decisions remain in force.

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


### Pending CLI prefix coverage

The following candidates use `src/packs/shared/build-cli-prefixes.mjs` and
keep their published base's policy, settings, inventory and fixtures unchanged.
Run `npm run build:pack -- PACK` for one candidate. Baseline 0.21.19, Node
0.6.13 and Hub 0.1.30 extend their existing builders with the same coverage
helper instead of adding another pending version. `node scripts/audit-codex-prefixes.mjs`
checks the latest manifest entries. Validate the batch with
`npm test -- --shield /absolute/path/to/shield tests/packs/shared/cli-prefix-coverage.test.mjs`.
Larger declarations and names such as `[` and `:` use
`codex-executable-prefixes-v2`, which requires Shield 0.85.0 or later.

| Pack | Candidate | Published base |
| --- | --- | --- |
| 1password | 0.1.2 | 0.1.1 |
| android | 0.1.1 | 0.1.0 |
| ansible | 0.1.1 | 0.1.0 |
| apple | 0.1.2 | 0.1.1 |
| aws-cdk-sam | 0.1.1 | 0.1.0 |
| box | 0.2.10 | 0.2.9 |
| bun | 0.1.1 | 0.1.0 |
| cloudflare | 0.1.3 | 0.1.2 |
| codegraphcontext | 0.1.1 | 0.1.0 |
| doppler | 0.1.2 | 0.1.1 |
| github | 0.11.27 | 0.11.26 |
| go | 0.1.1 | 0.1.0 |
| graphify | 0.1.1 | 0.1.0 |
| hcloud | 0.1.1 | 0.1.0 |
| java | 0.1.1 | 0.1.0 |
| opensearch-elasticsearch | 0.1.1 | 0.1.0 |
| opentofu | 0.1.1 | 0.1.0 |
| php | 0.1.3 | 0.1.2 |
| postgresql | 0.1.1 | 0.1.0 |
| prisma | 0.1.1 | 0.1.0 |
| python | 0.1.2 | 0.1.1 |
| repomix | 0.1.1 | 0.1.0 |
| rust | 0.2.14 | 0.2.13 |
| serena | 0.1.1 | 0.1.0 |
| sqlite | 0.1.1 | 0.1.0 |
| ssh | 0.1.1 | 0.1.0 |
| terraform | 0.1.1 | 0.1.0 |
| testrun | 0.2.23 | 0.2.22 |
| workbench | 0.4.4 | 0.4.3 |

Coverage includes literal CLI names and declared launcher aliases. Git's
subcommands are not executables. Literal names such as `:` and `[` are included
with the extended prefix capability. Absolute and project-relative
executable paths retain their host approval behavior; existing reviewed
`~/` prefixes are preserved. Prefixes do not authorize an operation.


## Source contract

Packs are declarative data. Pack format 2 (`schema_version: 2`) requires
`kind: pack`, explicit conditions, one decision per rule, and an exact
capability inventory. Custom rule documents keep `schema_version: 1`. Shield is the only program named in `engines`.
Shield 0.x packs use a compatible minimum version with `<1.0.0` as the ceiling.

The authoring schema supports settings, setting groups, setup questions,
conditional rules, preconditions, templates, fixture settings and GraphQL
predicates. Rust resolves
bindings before compilation. Custom documents keep their literal-only contract.
Regenerate the schema after changing its source:

```sh
node scripts/build-policy-schema.mjs
```

### Settings and onboarding

Shield's pack onboarding asks one question per setting. Most people accept
every default, so the defaults are the policy most projects run. Use a setting
when people will reasonably disagree about one decision, such as whether
pushing asks or whether typing into a connected program asks. A form that every
project should treat the same way is a plain rule, not a setting.

- **Default to loose.** Declare `default` as the value that allows. With no
  answer, the pack follows [Allow by default](../CLAUDE.md#allow-by-default). A
  stricter value is something a person chooses.
- **Default remote systems to `ask`.** A setting that changes remote
  infrastructure or data declares `default: ask`, and the rule behind it is an
  Allow with `when: [{setting: NAME, equals: allow}]`. Take it from
  `src/packs/shared/remote-settings.mjs`, and list it in the builder's
  `askByDefault` so the shared tests expect it. Terraform 0.3.0 is the example.
  Changes on a service that projects use every day, such as merging a pull
  request or publishing a package, keep `allow`.
- **One setting per decision.** Don't add a level, profile or preset setting
  that changes many rules at once: pack format 2 removed Loose, Recommended and
  Strict for that reason. Each rule depends on at most the setting that names
  its own decision.
- **Name the decision in the values.** A choice that switches a review takes
  `values: [allow, ask]`, and `[allow, ask, deny]` only when blocking a form is
  a real need. A single-value opt-in such as `enabled` suits something people
  turn on, like a Codex host export.
- **Put the stricter rule behind the setting.** Keep the Ask or Deny rule and
  add `when: [{setting: NAME, equals: ask}]`. The default value then matches no
  rule and the request falls through to Allow. Don't add an Allow rule just to
  hold the default, unless a broader Ask would catch the request: see
  [Add settings to a pack](#add-settings-to-a-pack).
- **Settings don't override safety.** Dangerous forms stay Deny and path checks
  stay in place whatever the answers are. A setting never allows destroying
  data, exposing credentials or leaving approved folders. Check that the
  setting's rule doesn't outrank them.
- **Phrase the question so "yes" is the default.** Write it as
  `Let the agent … without asking?`, not `Ask before …?`, and name the
  operation in plain words. The `description` says which requests the setting
  covers.
- **Share names across packs.** Packs that cover the same operation, such as
  git and gate, use the same setting name, values, default and question, and a
  shared case table keeps their decisions in step. Onboarding can then reuse
  answers.
- **Choose the layer.** A team decision uses the default `project` layer. A
  machine-specific value, such as an executable path, uses `layer: local`.
- **Test every value.** Fixtures cover the setting unset, set to its default
  and set to each other value, with the boundaries that keep their decision
  either way. When a setting replaces an unconditional rule, test that the
  stricter value decides those cases as the previous version did. Testrun
  0.2.25's `program_input` is a worked example.
- **Document it.** The release guide lists each setting with its values,
  default and effect, and says what still asks with any answer.

Run `npm test -- tests/packs/shared/setting-defaults.test.mjs` to check the
latest manifest version of every pack. For each action, include one identical
request with the setting omitted, set to allow and set to ask. The default
should match the permissive case unless it changes remote resources or data.
Node retains the spelling `project_node_tests: enabled` for existing projects.

Keep optional scope and trust settings separate from these action defaults.
Leave account, host, path and repository lists unset. A configured repository
list still limits GitHub reads unless the user widens it. Require an explicit
choice before trusting a remote host or Docker daemon, resetting a device app,
identifying a local service by port or granting extra host access.

### Add settings to a pack

Use these steps when a pack asks about something a project wants to allow, or
to review a whole pack. GitHub 0.11.30 is the worked example:
`src/packs/github/action-settings.mjs` holds the rules,
`src/packs/github/action-setting-cases.mjs` the expected decisions and
`tests/packs/github/github-action-settings.test.mjs` the tests.

For a new candidate, use the helpers in `src/packs/shared/action-settings.mjs`
and the checks in `test-support/action-settings.mjs`, as Git, Gate, Hub and
Testrun do. Git and Gate also share their setting declarations and a case table,
`src/packs/shared/version-control-setting-cases.mjs`; change both packs together.
The language packs take their package settings from
`src/packs/shared/package-settings.mjs`, so the names and questions match.

If the pack asks about nearly everything, loosen its fallback first, or each
setting covers one command among many that still ask. Go and Python do this with
`src/packs/shared/allow-by-default.mjs`. Write their cases with `bothForms`,
which runs each command directly and through a shell. When an Allow covers any
program, as `npx` does, leave out tools that have their own pack.

If the tool has its own confirmation, `ask` must still cover it. People may turn
the tool's prompt off and rely on Shield: Hub's `approvals` can do that for
`workspace_remove`, so `workspace_removal: ask` reviews the MCP tool too.

**1. List what still asks.** For each pack rule and gate (an entry in
`preconditions`) that asks or denies, note its `when`. Preview the reported
command too: another pack, or the agent's own permission check, may be what
asked.

**2. Sort each one.**

| The request | Do this | GitHub example |
| --- | --- | --- |
| Is a routine action some projects want to review | Add a setting | Merging, reviewing, publishing a release |
| Is already covered by a path or scope check | Make it a plain Allow | `gh run download` into an approved folder |
| Destroys data, changes access or runs other code | Keep the Ask or Deny | Deleting a repository, secrets, extensions |
| Has a target Shield can't verify | Keep the Ask | A GraphQL merge, which names a node ID |
| Is also covered by another pack | Add the setting to both packs, or neither | Pushing files, which Git covers too |

Name a setting after the action, such as `pull_request_merges`, not after a
command or a risk level. Prefer a few settings people will recognize over one
for each subcommand.

**3. Find every way to do the action.** One answer should cover them all: each
rule that matches the command, aliases (`gh release new` is `create`), MCP
tools, and options placed before the subcommand. Read the tool's `--help`. If
a route stays outside the setting, say so in its `description`.

**4. Check what the Ask was protecting.** Once the default is Allow, nobody
sees the rest of the command. Add a gate for each risky form, so it asks with
either value:

- **Bypasses and data loss:** `--admin` skips branch protection, and
  `--clobber` deletes the existing assets first.
- **Local files sent elsewhere:** check attachments, `--body-file` and
  `--input` against the approved read folders, and exclude credential files and
  agent settings. Include spellings that hide the path, such as `FILE#LABEL`,
  `name=@path` and quoted wildcards.

Use a gate rather than another rule: it applies whichever rule allows the
request. A gate that asks also overrides a rule that refuses, so its conditions
must leave out refused commands. AWS CDK and SAM 0.3.0 names the subcommands it
checks, and tests that `cdk destroy --output=/outside` stays refused.

**5. Check that the default allows.** Adding `when` to the Ask is enough only if
the request then reaches the tool's fallback Allow. A broader Ask can catch it
first: in GitHub, `review-api` asks about every other API write, and an MCP tool
that no rule matches asks. There, add a narrow Allow with
`when: [{setting: NAME, equals: allow}]`.

**6. Test it.** Besides every value of the setting:

- Run the cases with and without the pack's scope setting, such as
  `repository`. Targets outside the scope stay refused with either value.
- Run them with Baseline installed, which has its own rules for many tools.
- List by name the retained cases that become Allow, and review each one. An
  unexpected name means the change reaches too far.
- Compare the pack with the previous version, so the test fails if any other
  rule changed.

### Codex executable prefixes

`codex_executable_prefixes` (`codex-executable-prefixes-v1`) lists executables,
such as `[gh]` or `[~/.cargo/bin/cargo]`, whose commands Codex runs without
prompting and passes to Shield. Shield then decides each command with the
pack's rules: Allow runs it, Ask refuses it with a one-time `request_approve`
(packs with executable prefixes need explicit policy), and Deny refuses it.
The prefix removes Codex's prompt; it never decides a command.

Declarations allow up to 256 unique single-token prefixes of at most 128 bytes
each. More than 16 entries or extended literal basenames such as `[` and `:`
require `codex-executable-prefixes-v2` and Shield 0.85.0. Basenames cannot start
with a period or tilde or contain whitespace, control characters, slashes,
backslashes or colons, except for the literal `:`. Home paths still require
`codex-home-executable-prefixes-v1`.

Declare a prefix for every executable whose commands the pack decides, Allow
and Ask alike, so its Asks reach the user through Shield rather than a Codex
prompt. An allowed covered command runs outside Codex's sandbox, so declare a
prefix only for an executable whose Allow rules are complete enough to be its
only guard. The shared helper `src/packs/shared/build-codex-executable-prefixes.mjs`
adds the declaration and its guide text. Use
`src/packs/shared/executable-prefix-coverage.mjs` to complete inventory coverage
and `node scripts/audit-codex-prefixes.mjs` to check the latest candidates.

### MCP tool permissions

An MCP integration's `permissions` (`mcp-tool-permissions-v1`, Shield 0.81.0)
sets each agent's own approval for whole tools. Shield writes it as Claude Code
permission rules and Codex per-tool settings, and its hook still decides every
call, the same division as Codex executable prefixes. Declare:

- `allow` for every tool the pack allows or asks about. Shield
  still asks for, or refuses, the calls its rules ask about; the native Allow
  only removes the agent's duplicate prompt.
- `deny` only for a tool the pack denies on every call. The
  agent blocks or hides it before Shield sees the call.
- No `ask`. It makes the agent prompt even for calls Shield allows.

Take the tool names from the pack's own MCP tool inventory and test the map against it, as
`src/packs/workbench/build-tool-permissions.mjs` does. An integration declares
at most 2048 tools; a map with more than 64 needs Shield 0.82.0, since 0.81.0
rejects it with "MCP tool permissions must name 1 to 64 tools". Packs
published before Shield 0.81.0 use the Claude-only
`agents.claude.permissions` (`claude-mcp-permissions-v1`); moving a pack to
`permissions` extends its decisions to Codex and shows in the pack review.

Structural checks do not establish Rust regex validity, resolved capabilities,
argument relationships, path semantics or resource bounds. Production Shield
admission and fixture decisions remain required. Historical schemas are retained
for inspecting frozen documents, not authoring new policy:
`schemas/policy-format-1.schema.json` checks pack format 1 releases.

## Validate

The regular suite discovers tests under `tests/packs/`, `tests/registry/` and
`tests/tooling/`. Use `npm run test:native` for the separate suite under
`tests/native/`. The test runner also accepts the older `tests/*.test.mjs` and
`scripts/*.test.mjs` paths used in guides. The two Node test symlinks in
`scripts/` keep literal paths used by signed Node fixtures available.

Install locked tooling when needed:

```sh
npm ci --ignore-scripts
```

While working, run only the tests of the packs or tools you changed, and leave
the rest to the release. Name every file in one command: each command compiles the
schemas again.

```sh
npm test -- --shield /absolute/path/to/shield tests/packs/shared/current-tool-packs.test.mjs
npm test -- --shield /absolute/path/to/shield tests/packs/testrun/testrun-current-pack.test.mjs
npm test -- --shield /absolute/path/to/shield tests/packs/github/github-graphql-pack.test.mjs
npm test -- --shield /absolute/path/to/shield --workbench /absolute/path/to/workbench tests/packs/workbench/workbench-pack.test.mjs
```

The full suite runs every test file:

```sh
npm test -- --shield /absolute/path/to/shield
```

You rarely need it. The release helper runs it before signing when the Shield
version differs from the last full run, when a file that any test can use changes
(such as `schemas/`, `test-support/` or `package-lock.json`), when no test covers
a changed path, or with `--full`. Otherwise it runs only the test files a change
affects:

- those that import a changed module, directly or through others;
- those that import or name a changed command in `scripts/`, such as
  `scripts/build-pack.mjs`, which every new version changes;
- for a changed pack, those that name it and those that check every pack in
  `release.json`;
- after a Hub version change, those that use the Hub executable.

Documentation, skills, `AGENTS.md`, and this checkout's own `.shield/` and `.hub/`
settings select nothing: tests create their own projects, and fixtures get their
configuration from the packs they name. `untested` in `test-support/selection.mjs`
lists these paths. Before adding one, confirm that no test reads it. Executables are compared by the version they report, so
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
`src/packs/baseline/preview.mjs`: sed target evidence and, from Shield 0.33,
trailing ripgrep options and hidden walks in the fixture project. Adaptations
also cover recursive grep's working directory from Shield 0.36, the exact
stable missing-path ripgrep fixture from Shield 0.40, and from Shield 0.70.2
the Recommended `grep` of a verified-absent path and of a folder without `-r`,
which take the read rule's decision. Adaptations match exact
reviewed arguments; published fixture bytes remain unchanged. Outside and
protected missing paths retain independent denial fixtures.

### Keep tests fast

Published versions never change, so checking all of them again costs more with
every release. `test-support/past-passes.mjs` remembers their checks that passed, in
`node_modules/.cache/`, for 30 days:

- `shield-replay-cache.mjs` remembers a `test-pack` run when every pack and fixture
  file in it is published and the fixture project is this checkout. The key covers
  the Shield executable, the arguments and the contents of the files.
- `tests/registry/policy-schema.test.mjs` remembers each pack by its contents, the
  schemas and the code that validates it.

A file counts as published when it matches its signed copy in `public/`. Pending
versions are checked in full every time. Fixtures can also depend on whether a
path exists in the checkout, which the key leaves out. To check everything again,
use `npm test -- --no-cache` or the release's `--full`. CI starts with nothing
remembered.

When you add or change a test:

- Give a loop over published versions the same treatment: use
  `assertShieldFixtures` or `runShieldFixtures` with the published files, or
  `pastPasses()` with a key that covers everything the check reads.
- Get validators from `schemaValidator`, which compiles each schema once in a
  process. Compiling the current one takes several seconds.
- Compare processor time rather than elapsed time, for example with
  `process.cpuUsage()`. Other work on the machine can make a test take ten times
  longer. `.test-timings.json` has the last elapsed time of each file.
- Run tests with `npm test`, not `node --test`. The runner turns off Node's
  Maglev compiler, which in Node 24 can keep a process busy for minutes after its
  last test passed.

### Native acceptance

Native hook acceptance is separate. Run it when native integration behavior
changes, with host access for its isolated projects and Unix PTYs:

```sh
npm run test:native -- --shield /absolute/path/to/shield
```

## Publish

AWS, Doppler and 1Password declare CLI credential, configuration and endpoint
overrides in `src/packs/shared/build-credential-environment-packs.mjs`. Regenerate with
`node scripts/build-credential-environment-packs.mjs`. Validate their inherited
and independent fixtures with
`npm test -- --shield /absolute/path/to/shield tests/packs/shared/credential-environment-packs.test.mjs`.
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

Before the first release on a machine, copy `.env.example` to `.env` and fill it
in. `npm run release` loads it, and Git ignores it. It names the signing keys and
the Shield and Hub executables, never key material.

Run one release command for the batch, using one pending reference:

```sh
npm run release -- canonic/PACK@VERSION
```

Replace `PACK` and `VERSION` with the prepared pack. The command processes every
manifest entry, not just that reference. `--key`, `--shield` and `--hub` replace a
path from `.env` for one run. In a terminal it asks for a missing key or Shield
path. The ignored `.release-tested.json` only records the versions that passed the
last full test run.

When a Hub candidate targets a newer interface than the installed executable,
select the matching build with `--hub /absolute/path/to/hub`. The release helper
checks that executable during preflight, forwards it to the suite's catalog
comparison. Set `CANONIC_RELEASE_HUB_PATH` in `.env` to use it every time.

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

During a test run, `test-support/shield-replay-cache.mjs` reuses a passing
`__internal test-pack` result when the Shield executable, arguments, file
contents, working directory and environment match. Batched replays also
check the fixture paths because the report identifies files by path. Failures
run again, and other Shield commands pass through. The runner deletes the cache
after the run; [Keep tests fast](#keep-tests-fast) describes what later runs reuse.
Pass `--no-cache` to `npm test` to evaluate every replay.
Native acceptance runs always evaluate every replay.

After signing, it commits every uncommitted path with a message naming each
new pack version, from its source or its signed copy. It refuses uncommitted
paths outside the release's files (`packs/`, `public/`, `src/`, `scripts/`, `tests/`,
`test-support/`, `fixtures/`, `schemas/`, `docs/`, `release.json`, `README.md` and the npm manifests) before committing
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

### Withdrawing releases

Published releases are immutable and the publisher refuses to drop one, with
one exception: a release that no supported Shield can load, or that is unsafe
to install, can be withdrawn. Withdrawal removes it from the catalog, its
history page and `public/`; it never changes another release's bytes.

1. Remove its path from `release.json` `packs` and add `OWNER/NAME@VERSION` to
   `withdrawn`. The list only grows: a withdrawn version can never be published
   again, under any bytes, so a fix is always a new version.
2. Delete its pack directory, and the builders and tests that only produce or
   check it. A later release built from it is checked as published instead.
3. Release as usual. The publisher refuses any other dropped release.

Shield keeps installed verified bytes; clients that pinned a withdrawn version
can no longer fetch it and must move to a current one. A pack keeps at least
one release.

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
