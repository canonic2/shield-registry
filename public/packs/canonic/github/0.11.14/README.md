# canonic/github 0.11.14

When a repository option is denied, Shield explains that the target must be
listed in the pack's `repository` setting. Use the exact letter case of a
listed entry. To access a missing repository, add it through a reviewed change
to that setting. Policy decisions follow [0.11.13](../0.11.13/README.md).

Generate with `node scripts/build-github-repository-guidance.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-repository-guidance.test.mjs`.
