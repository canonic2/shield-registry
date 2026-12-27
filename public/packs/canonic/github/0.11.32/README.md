# canonic/github 0.11.32

With a `repository` list, `gh issue list` and `gh pr list` accept `OR`, `AND`
and `NOT` in `--search` when they are in parentheses:

```sh
gh issue list -R acme/web --state all --search '(sqlite OR sqlite3) in:title,body'
gh pr list -R acme/web --search '(crash OR panic) -label:wontfix'
```

A group holds plain words and filters that narrow the search, such as `in:`,
`label:` or `created:`. The search can have several groups.

These are still refused:

- operators outside parentheses. gh adds the repository after the search, and
  some versions, such as 2.75, don't group the search first. There,
  `sqlite OR sqlite3` would search all of GitHub for the first word;
- `repo:`, `org:`, `user:`, `owner:` and any filter the pack doesn't know;
- quotes, nested parentheses and incomplete expressions.

The refusal shows the accepted form. Searching for each term separately also
works. Without a `repository` list, searches aren't limited.

All other decisions follow [0.11.31](../0.11.31/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-grouped-searches.test.mjs`.
