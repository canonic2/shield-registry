# Baseline permissions 0.21.11

Shield help-only requests can use `--project PATH` when the path is inside
an approved readable root and outside protected project state. Help without a
project selector still works. Shield administrative commands retain their
existing operator boundaries.

See [Baseline 0.21.10](../0.21.10/README.md) for the preceding release.

Generate with `node scripts/build-baseline-shield-help.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/baseline-shield-help.test.mjs`.
