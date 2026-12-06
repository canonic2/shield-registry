# Baseline permissions 0.21.12

Requires Shield 0.75.0 or later with the `path-reaches-v1` capability.

When Baseline is installed, a modeled operation that writes or removes a
Shield policy source in the project asks for approval. This includes the
write destination of a copy and both sides of a move. Reading the policy,
inspecting ownership and diffs, and previewing a discard follow the same
permissions as other reads and inspections. Explicit path denies still apply.

The rule covers the standard `.shield/` and `.config/shield/` policy sources.
Projects with other policy locations can declare permissions for those paths.
Clients with built-in policy-write protection continue to apply that protection.

See [Baseline 0.21.11](../0.21.11/README.md) for the other rules.

Generate with `node scripts/build-baseline-shield-policy-edits.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-shield-policy-edits.test.mjs`.
