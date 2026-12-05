# canonic/github 0.11.15

`gh label list -R OWNER/REPO --search claim:issue-173 --json name,description`
can search labels in a listed repository in Loose and Recommended. Label
search accepts text containing punctuation because GitHub CLI sends the
search string as a filter on the chosen repository's labels. Strict asks.
The existing Codex prefix covers this command. Issue and pull request list
searches still use the plain-word check.

See [0.11.14](../0.11.14/README.md) for other decisions.

Generate with `node scripts/build-github-label-search.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-label-search.test.mjs`.
