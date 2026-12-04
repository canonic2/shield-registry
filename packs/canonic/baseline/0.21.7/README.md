# Baseline permissions 0.21.7

Loose and Recommended allow web searches, such as Claude Code's WebSearch and
Codex's searches, for any query. Strict asks, because a query can carry
project text such as file contents or private names.

Web fetches are unchanged: outside Strict, only `curl` and `wget` reads of
local development servers are allowed. Other fetches, including an agent's
fetch of a local server, still need a fetch rule.

Its fixtures expect Shield 0.70.2 or later, which allows two Recommended
`grep` reads through the read rule: `grep -r` of a missing folder and
`grep` of a folder without `-r`. The rules for them are unchanged. This
release keeps the Shield `>=0.66.0, <1.0.0` engine range.

Other rules and requirements match [Baseline 0.21.6](../0.21.6/README.md).

Generate with `node scripts/build-baseline-web-search.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-web-search.test.mjs`.

Licensed under MIT.
