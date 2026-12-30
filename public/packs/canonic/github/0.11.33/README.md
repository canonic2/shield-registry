# canonic/github 0.11.33

With a `repository` list, pull request and issue text may start with a dash.
For example, `gh pr create -R acme/app --title 'Docs' --body '- Read this'`
uses `acme/app`. The same check applies to `--repo` and to issue comments.

Text in `--body`, `-b`, `--title`, `-t`, `--subject` and `--notes` cannot
supply a missing repository or hide one outside the list.

## Searching listed repositories

With a `repository` list, use a plain GET and put the complete query in
the endpoint. This pack requires Shield's `setting-regex-parts-v1` capability.

```sh
gh api 'search/code?q=discard+repo:acme/app' --jq '.items[].path'
gh api 'search/issues?q=repo:acme/app+is:open'
```

Searches of code, issues and commits can include several `repo:` terms.
Each must name a listed repository. Use `+` or `%20` between plain terms.
Queries with fields, files, quotes, `OR`, `NOT`, `org:`, `user:` or
unrecognized syntax still ask.

With a `repository` list, `gh issue list` and `gh pr list` also accept one or
more balanced double-quoted phrases of simple words in `--search` / `-S`,
alongside plain words and safe filters such as `in:title`:

```sh
gh issue list --repo acme/app --state all --search '"Example Project" in:title'
gh issue list --repo acme/app --state all --search '"Example Project" "second phrase" in:title'
```

Scope qualifiers, escaped or unmatched quotes, boolean operators outside
parentheses and quoted expressions combined with parentheses stay refused.

## GraphQL queries from files

When `gh api graphql` reads a query from a file with `--input` or `@file`,
Shield cannot inspect the query contents and keeps the request at Ask. The
review now explains why and offers the inline `gh api graphql -f query='...'`
form that Shield can verify.

## Linting a workflow from standard input

Use `git show HEAD:.github/workflows/ci.yml | actionlint -stdin-filename .github/workflows/ci.yml -`
to show the workflow name in diagnostics. The separate name must be in an
approved readable folder. Custom checker programs still need review.

Other decisions follow [0.11.32](../0.11.32/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-text-options.test.mjs`.
