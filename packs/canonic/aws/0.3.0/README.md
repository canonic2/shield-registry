# canonic/aws 0.3.0

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Variables are now settings, with the same names and values: `profile`,
`blocked_profiles`, `regions`, `local_endpoint`, `codex_host_aws_cli`,
`allowed_profiles`, `read_only_profiles`.

Rules, settings and coverage otherwise follow [0.2.4](../0.2.4/README.md).

Regenerate with `npm run build:pack -- aws`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/format-2.test.mjs`.
