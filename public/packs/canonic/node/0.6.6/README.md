# Node permissions 0.6.6

Loose and Recommended allow `corepack pnpm check:example` like the equivalent
direct pnpm script. Strict asks. The script name follows `pnpm` immediately.
Package-manager selection, built-in commands, leading options and explicit
execution modes keep their existing checks.

Other decisions follow [0.6.5](../0.6.5/README.md).

Generate with `node scripts/build-node-corepack-shorthand.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-corepack-shorthand.test.mjs`.
