# canonic/gate 0.2.19

An explicit `--config` option or MCP `config` field selects a policy file
that controls repository ownership and operations. Shield now requires the
file to be inside approved read roots and outside protected locations. CLI
paths can be relative to the invocation directory. MCP paths are absolute.
Bundled documentation and built-in CLI help don't read the policy file.
This also applies to retained operations that read a policy file. Gate can
read an explicit policy during preview, before deciding whether to apply it.
Select an approved policy file or add its folder to Shield's read roots through
review before retrying.

Gate 0.38.0 can remove branches whose changes are already in a kept ref,
including after a squash merge. Force-removing branches with unique changes
still requires review. Network defaults still select bound remotes. The
prior [operation decisions](../0.2.18/README.md) apply.

The checked Gate 0.38.0 source still omits `worktree_repair`, as documented
in the [retirement ledger](../0.2.6/README.md#retained-compatibility). Moved and
copied worktrees need no repair command. The older form and its independent
fixtures are retained, with the new configuration path boundary. Removal is
deferred pending published feature-release evidence.

Generate with `node scripts/build-gate-config-paths.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/gate-config-paths.test.mjs`.
