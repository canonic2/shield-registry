# Bun permissions 0.3.1

Requires Shield `>=0.98.0, <1.0.0`.

## Inline Bun code (`inline_code`)

Adds the `inline_code` setting (`allow` by default; choose `ask` to review),
shared with the Baseline, Python, Node and PHP packs:

- With `allow`, directly supplied literal inline Bun code (`bun -e`, `-p`,
  `--eval`, `--print`) runs from an approved write folder with
  `trust_inline_code: true`.
- With `ask`, `bun-code-0` explicitly asks even when Baseline's `inline_code`
  is set to `allow`.
- With either value, standard input (`bun -`), unlisted leading flags
  (`bun --smol --eval`), `bun run -e`, startup environment overrides
  (`BUN_OPTIONS`, `NODE_OPTIONS`), opaque shell substitutions
  (`bun -e "$(...)"`), piped downloads and running outside approved write
  folders continue to ask or be refused.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- bun`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/bun/bun-inline-code.test.mjs`.
