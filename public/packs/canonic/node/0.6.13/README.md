# Node permissions 0.6.13

Requires Shield 0.85.0 or later with `argument-path-indices-v1` and
`codex-executable-prefixes-v2`.

Shield publishes Codex executable prefixes for Node, package managers, runners
and every other declared CLI tool and alias. Codex hands those
commands to Shield without a separate sandbox approval for each script. Shield
still evaluates the full invocation: inline code, preloads, outside scripts and
other requests requiring review retain their decisions. This prefix does not
grant trusted execution to arbitrary scripts or child processes.

`node FILE [ARGS...]` accepts relative and absolute script paths ending in
`.js`, `.cjs`, `.mjs`, `.ts`, `.cts` or `.mts` when the script resolves
inside the project. Loose and Recommended allow; Strict asks. For example,
`node tools/check.mjs status` and `node /work/acme/tools/check.mjs status`
have the same decision when `/work/acme` is the project.

An existing script can execute through the native shell hook when `NODE_OPTIONS`
is observed empty or unset and the working directory is inside the project.
This trusts the script's imports and child processes, including future changes
to that code. Strict still asks. Missing scripts retain their preview decision,
but do not gain execution trust.

Only the first operand selects the script. Later arguments belong to that
script, and are not interpreted as script paths. The check follows symlinks;
a link to code outside the project asks, for either path spelling. Inline code,
preloads and scripts outside the project keep their review. A path check does
not restrict the script's imports, child processes or runtime file access.

Other decisions follow [0.6.12](../0.6.12/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-absolute-scripts.test.mjs`.
