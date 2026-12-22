# canonic/github 0.11.29

Requires Shield `>=0.92.0, <1.0.0`, the first release whose text selectors can
ignore letter case.

## Repository names in any letter case

GitHub treats `acme/web` and `Acme/Web` as one repository. The `repository`
setting now does too, wherever a request names a repository: `-R` and
`--repo`, GitHub URLs, `gh repo` and `gh label clone` operands, issue
transfers, REST paths, GraphQL `repository(owner, name)` roots and MCP
arguments.

| Request, with `acme/web` in the setting | 0.11.28 | 0.11.29 |
| --- | --- | --- |
| `gh pr list -R Acme/Web` | Deny | Allow |
| `gh api repos/Acme/Web/issues` | Deny | Allow |
| `gh pr list -R acme/website` | Deny | Deny |
| `gh api Repos/acme/web/issues` | Deny | Deny |

Only ASCII letters are compared without case. In a GitHub URL, that includes
`https://github.com/`. The rest of a REST path stays exact, and a repository
outside the setting is still refused.

## Refusals of another repository

Some refusals advised copying the listed spelling, even when the request named a
different repository, and others only pointed at listed repositories. They now
also say that the user can approve the one request or add the repository to the
setting.

Everything else carries forward from [0.11.28](../0.11.28/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-names.test.mjs`.
