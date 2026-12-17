# canonic/box 0.3.0

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Rules, settings and coverage otherwise follow [0.2.10](../0.2.10/README.md).

Regenerate with `npm run build:pack -- box`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`.
