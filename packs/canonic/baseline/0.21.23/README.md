# Baseline permissions 0.21.23

The Shield MCP confirmation rule retains `protection_set` unchanged for older
clients. It asks as before, with the same matching and fixtures.

First absent version: [Shield 0.88.0](https://github.com/canonic2/canonic/releases/tag/shield/v0.88.0).
Agent settings now follow policy and `access_paths`; the tool has no replacement.
No subsequent Shield feature release is published yet. Removal is deferred until
three subsequent feature releases are published: earliest 0.91.0, after 0.89.0,
0.90.0 and 0.91.0. Keep the rule longer if a supported client still needs it.

Other behavior follows [0.21.22](../0.21.22/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-retired-protection.test.mjs`.
