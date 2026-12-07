# canonic/github 0.11.18

`gh issue view`, `gh pr view` and `gh pr checks` with a listed repository
accept any `--jq`/`-q` or `--template`/`-t` expression as an option value, so
a slice inside an interpolation, as in
`gh issue view 22 -R OWNER/REPO --json title,body --jq '"\(.title)\n\(.body[0:1500])"'`,
takes the same decision as the expression without the slice: Loose and
Recommended allow, Strict asks. Expressions that read the environment through
`env`, `$ENV`, `include` or `import` still ask, and an operand naming another
repository, a URL or `owner:branch` is still refused.

A view with a leading `-R` before the subcommand and an expression, as in
`gh -R OWNER/REPO pr view 12 --json url --jq .url`, now asks instead of being
refused: the repository is listed, but no read rule covers an expression with
a leading `-R`. Put `-R` after the subcommand to read without review.

See [0.11.17](../0.11.17/README.md) for other decisions.

Generate with `node scripts/build-github-view-expressions.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-view-expressions.test.mjs`.
