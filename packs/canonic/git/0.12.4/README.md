# Git permissions 0.12.4

Requires Shield `>=0.58.0, <1.0.0`.

From a Gate project root, Loose and Recommended publish a Codex prefix for
`git -C .gate/repos/public rebase --onto`. Shield requires the directory to
resolve inside the project and the command to supply a new base and any explicit
upstream and branch as positional revisions. Extra options and Strict require
review. Other Git commands follow [0.12.3](../0.12.3/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.12.4`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-gate-rebase.test.mjs`.
