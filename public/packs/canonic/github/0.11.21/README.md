# canonic/github 0.11.21

The GraphQL `deleteLabel` mutation through `gh api graphql` now has its own
rule, `graphql-mutation-delete-label`, whose reason names the action:

> Delete a repository label, removing it from every issue and pull request, through a reviewed GraphQL mutation; review the target and consequences.

Before, it shared `graphql-mutation-destructive` with the comment deletions, and the
approval described it as deleting a comment. The decisions don't change: Loose
and Recommended ask, Strict denies, and the repository setting's unverified
target review still applies.

See [0.11.20](../0.11.20/README.md) for other decisions.

Generate with `node scripts/build-github-delete-label-reason.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-delete-label-reason.test.mjs`.
