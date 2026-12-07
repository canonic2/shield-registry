# Node permissions 0.6.11

Package-manager commands this pack doesn't list now ask, as the pack intends,
when Baseline is also installed. Before, Baseline's fallback refusals tied with
the pack's fallback review rules, and Deny won the tie.

```sh
yarn dedupe pg
pnpm dedupe
npm dedupe
corepack pnpm dedupe
```

Each review rule for unlisted npm, pnpm, Yarn and Corepack commands has a
regular twin with the same Ask decision, so it outranks other packs' fallbacks.
The twins accept any arguments, the lowest rank, so the pack's specific rules
still decide the forms they cover, and a Deny from this or another pack still
wins.

The twins also decide commands with a directory option (`npm --prefix`,
`pnpm --dir`, `pnpm -C`, `yarn --cwd`) as written, so Shield no longer
retries them without the option. With Baseline those were denied and now ask.
Without Baseline, a form such as `yarn --cwd packages/example install` now
asks where [0.6.10](../0.6.10/README.md) allowed it; run it from that folder
instead.

Other decisions follow [0.6.10](../0.6.10/README.md).

Generate with `node scripts/build-node-unlisted-review.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-unlisted-review.test.mjs`.
