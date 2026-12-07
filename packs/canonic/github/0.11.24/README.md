# canonic/github 0.11.24

Codex runs a command outside its sandbox without asking when it starts with a
prefix that an allowing Shield rule exports. With the repository setting, this
release adds the prefix `gh api`, so Codex no longer asks for network access on
the `gh api` calls Shield allows: repository REST reads, job logs, GraphQL
queries and routine mutations.

A Codex prefix is literal, so it covers every `gh api` call. Shield still
decides each full command, and no decision changes. In Codex, a covered command
can't be asked about: the `gh api` forms Shield asks about (merges, destructive
mutations, review submissions, branch deletion and other endpoints) are refused
instead, and the agent can request a one-time approval.

See [0.11.23](../0.11.23/README.md) for the other Codex prefixes and
[0.11.22](../0.11.22/README.md) for other decisions.

Generate with `node scripts/build-github-api-prefix.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-api-prefix.test.mjs`.
