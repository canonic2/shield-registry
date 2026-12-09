# Baseline permissions 0.21.17

All profiles allow Shield's `patch_prepare` tool on a
[matching Shield connection](../0.19.0/README.md#shield-mcp). It turns an
inline Git diff into one native Codex `apply_patch` payload for the enrolled
project or a verified Hub checkout of it. Preparation reads file metadata and
registration evidence only: it opens no file contents, grants no permission and
edits nothing. Codex applies the payload with its own tool, and Shield's native
hook checks every file in it. Connections that do not match, such as another
project, a wrapper or HTTP, still ask.

Shield 0.81.0 and later provide the tool. Older Shield versions do not list it,
so the rule has no effect there. This release keeps the Shield
`>=0.79.0, <1.0.0` engine range.

Other rules and requirements match [Baseline 0.21.16](../0.21.16/README.md).

Generate with `node scripts/build-baseline-patch-prepare.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-patch-prepare.test.mjs`.

Licensed under MIT.
