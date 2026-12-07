# canonic/github 0.11.16

With the repository setting, two REST writes to a listed repository keep their
Ask in every profile but now explain what they do instead of the generic
"Review API access, credentials, extensions or configuration explicitly":

- **Pull request review:** `gh api repos/OWNER/REPO/pulls/N/reviews --method POST
  --input review.json` (or `-f`/`-F` fields) submits a public review with its
  verdict, body and inline comments. `gh pr review` cannot carry inline comments,
  so this is the supported route.
- **Branch deletion:** `gh api -X DELETE repos/OWNER/REPO/git/refs/heads/BRANCH`
  deletes the branch and closes any open pull request that uses it.

`--jq`/`--template` expressions follow the plain REST read check, and
`--hostname` must be `github.com`. Custom headers, previews, other endpoints
and methods, or requests without the repository setting keep the generic review.
The repository scope and literal-path gates apply as before.

See [0.11.15](../0.11.15/README.md) for other decisions.

Generate with `node scripts/build-github-rest-write-reasons.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-rest-write-reasons.test.mjs`.
