# canonic/github 0.11.11

Scoped REST reads accept GitHub compare ranges such as
`gh api repos/acme/widgets/compare/main...release`. A path segment containing
only one or two dots is refused, including before a query or fragment.
Repository scope and the existing REST method and output checks apply.

See [0.11.10](../0.11.10/README.md) for the previous release.

Generate with `node scripts/build-github-compare-path.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-compare-path.test.mjs`.
