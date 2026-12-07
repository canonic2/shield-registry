# canonic/github 0.11.19

`gh issue list` and `gh pr list` with a listed repository accept lowercase
`not` and `and` as ordinary words in `--search`/`-S`, whatever other listed
options accompany them, so
`gh issue list -R OWNER/REPO --search "required check could not be completed" --jq '.[].title'`
takes the decision of other plain-word searches. Uppercase `AND` and `NOT`
are still refused there, as are qualifiers such as `repo:`, parentheses and
quotes. The word `or` stays refused in every letter case, because an `OR` can
widen a search beyond the listed repository.

See [0.11.18](../0.11.18/README.md) for other decisions.

Generate with `node scripts/build-github-search-words.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-search-words.test.mjs`.
