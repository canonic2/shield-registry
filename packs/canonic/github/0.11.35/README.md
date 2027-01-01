# canonic/github 0.11.35

## `--jq` / `-q` string literals and field names

`gh` `--jq` and `-q` filters now allow `env`, `include` and `import` when they
appear inside double-quoted jq string literals (such as `test("config/env.py")`
or `test("\\.env")`) or after a dot as field names (`.env`, `.include`,
`.import`).

```sh
gh api repos/acme/app/commits/main --jq '.files[] | select(.filename | test("config/env.py"))'
gh pr view 1 --repo acme/app --json files --jq '.files[].path | select(test("\\.env"))'
```

Using `env`, `$ENV`, `include` or `import` as jq expressions — including inside
string interpolation `\(...)` — continues to ask, and `--template` / `-t`
expression checks remain unchanged.

## Quoted phrases inside parenthesized Boolean searches

With a `repository` list configured, `gh issue list` and `gh pr list` `--search`
/ `-S` now allow balanced double-quoted phrases of simple words inside and
beside parenthesized Boolean groups:

```sh
gh issue list -R acme/app --state open --search '(worktree OR "read roots")'
gh pr list -R acme/app --state open --search '("read roots" OR "write roots") in:title'
```

Unparenthesized `OR` / `AND` / `NOT`, scope-changing qualifiers (`repo:`,
`org:`, `user:`, `owner:`, `enterprise:`) anywhere in the query, unmatched or
escaped quotes, nested parentheses, empty groups, and unlisted or omitted
repositories continue to be denied.

## Issue dependency API writes (`blocked_by`)

`gh api` now allows adding and removing `blocked_by` issue dependencies on
`github.com`:

```sh
gh api --method POST repos/acme/app/issues/42/dependencies/blocked_by -F issue_id=12345 --jq '.html_url'
gh api --method DELETE repos/acme/app/issues/42/dependencies/blocked_by/12345
```

`POST` accepts explicit `-X` / `--method POST` or implicit `POST` with a numeric
`issue_id` passed via `-F` / `--field` / `-f` / `--raw-field`, plus safe
`--jq` / `-q` and `--template` / `-t` filters. With a `repository` list
configured, unlisted repositories, path traversal and placeholders remain denied
(even when `read_repositories` or `read_all_repositories` is enabled). Custom
headers, `--input`, `=@` file uploads, other hosts, arbitrary endpoints and
unsafe output expressions continue to ask.

Other decisions follow [0.11.34](../0.11.34/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-jq-string-literals.test.mjs`.
