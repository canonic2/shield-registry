# canonic/github 0.11.10

Requires Shield `>=0.66.0, <1.0.0`.

Admits the GitHub GraphQL `deleteLabel` mutation through `gh api graphql`.
It requires a label node ID in `input.id` and supports the `clientMutationId`
payload field. Deleting a label removes it from every issue and pull request
that uses it. Loose and Recommended ask for approval. Strict denies the request.

See [0.11.9](../0.11.9/README.md) for actionlint and
[0.11.7](../0.11.7/README.md) for other GitHub CLI and MCP permissions.

Generate with `node scripts/build-github-delete-label.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-delete-label.test.mjs`.
