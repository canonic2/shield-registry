# GitHub permissions 0.11.26

With the repository setting, these commands work in listed repositories:

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| `gh search code`, `issues`, `prs` and `commits` with `-R OWNER/REPO` | Allow | Allow | Allow |
| `gh api repos/OWNER/REPO/... -H 'Accept: application/vnd.github.raw'` | Allow | Allow | Allow |
| `gh label create` and `gh label edit` with `--color` or `--description` | Allow | Allow | Ask |
| `gh label edit NAME --name NEW` | Ask | Ask | Ask |
| `gh label delete NAME` | Ask | Ask | Deny |
| `gh issue transfer NUMBER DESTINATION -R SOURCE`, both listed | Ask | Ask | Ask |
| `gh api repos/OWNER/REPO/labels/NAME --method PATCH` | Ask | Ask | Ask |

```sh
gh search code "parse config" -R acme/web --extension rs --json path
gh label edit "product: tools" -R acme/web --color 1d76db
gh issue transfer 461 acme/web-internal -R acme/web
```

Repeat `-R` to search several listed repositories. A search is refused without
`-R`, with `--owner`, with the qualifiers `repo:`, `org:`, `user:` or
`owner:`, and with `OR`, `AND`, `NOT`, quotes or parentheses, because those can
reach past the listed repositories.

Only an `Accept` header naming `application/json` or an
`application/vnd.github` media type reads without review. Other headers ask.
A label name in a REST path may write a space as `%20` in the last segment;
other escapes are refused.

`gh COMMAND VERB --help` prints local usage and needs no repository.

## Read a repository outside the list

A `gh api` request for an unlisted repository is refused, and the refusal names
the repository setting. To review single reads instead, for example of an
upstream project, set `unlisted_reads` to `true`. Loose and Recommended then
ask for a plain GET of one endpoint on github.com; Strict still refuses.

```sh
gh api 'repos/example/upstream/contents/src?ref=main'
```

Before turning it on, consider:

- gh uses the signed-in account, so a response can include private content that
  account can open.
- The agent host decides how an Ask is answered and may approve it without
  showing it to a person.
- An approval covers one request. It does not add the repository to the list.

Requests with a method, headers, fields, a body or pagination, other hosts and
GraphQL keep their refusal. Without the repository setting, `unlisted_reads` has
no effect.

Other decisions follow [0.11.25](../0.11.25/README.md).

Generate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-maintenance.test.mjs`.
