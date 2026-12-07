# canonic/github 0.11.20

With the repository setting, `gh issue list` and `gh pr list` accept search
qualifiers that only filter the listed repository's issues and pull requests,
so these take the decision of other scoped list searches:

```sh
gh issue list -R OWNER/REPO --state open --search "label:P0,P1" --json number,title
gh pr list -R OWNER/REPO --state all --search "327 in:body" --json number,title,state
gh issue list -R OWNER/REPO --search "Hub in:title -label:wontfix" --json number,title
```

Accepted, each optionally negated with `-`: `label:`, `author:`, `assignee:`,
`mentions:`, `commenter:`, `involves:`, `reviewed-by:`, `review-requested:`,
`milestone:`, `created:`, `updated:`, `closed:`, `merged:`, `comments:` and
`reactions:` with a value, plus `in:title|body|comments`,
`is:open|closed|merged|unmerged|draft|locked|unlocked|issue|pr`,
`state:open|closed`, `no:label|assignee|milestone|project`, `draft:true|false`
and `review:none|required|approved|changes_requested`. Names are lowercase and
values contain no whitespace, colon, parentheses or quotes, so a multi-word
label still needs `--label`.

`repo:`, `org:`, `user:`, `owner:` and any other qualifier, quoted values,
`or` in any case, uppercase `AND` and `NOT` and parentheses are still refused.

See [0.11.19](../0.11.19/README.md) for other decisions.

Generate with `node scripts/build-github-search-qualifiers.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-search-qualifiers.test.mjs`.
