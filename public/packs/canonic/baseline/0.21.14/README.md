# Baseline permissions 0.21.14

Shield can allow jq's `--slurpfile NAME FILE` and `--rawfile NAME FILE` in
every profile when it verifies the inline filter and every input path. The
same read roots and credential-folder exclusions apply to binding files and
positional inputs. Unverified inputs are refused with jq-specific guidance.
Loading a jq program file, loading modules or reading the environment keeps
its approval requirement.

On Shield 0.78.0, `policy_propose` can name a pending proposal with
`supersedes_proposal_id`. Preparing or reviewing a replacement keeps its
existing permission on a verified Shield connection. Applying it still
requires approval in every profile.

This release requires Shield 0.77.3 or later within the 0.x series. Shield
0.77.2 and older continue to use a compatible Baseline release.

See [Baseline 0.21.13](../0.21.13/README.md) for the preceding release.

Generate with `node scripts/build-baseline-jq-data-files.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-jq-data-files.test.mjs`
using a Shield build that includes
[jq data-file modeling](https://github.com/canonic2/canonic/pull/501).

Licensed under MIT.
