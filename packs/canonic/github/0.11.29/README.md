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

## Reads of other repositories

With the `repository` setting, `gh api` can't read a repository outside it.
Two optional settings open those reads. Both are off by default.

| Setting | Allows without asking |
| --- | --- |
| `read_repositories` | Reads of up to four listed owners (`OWNER`) or repositories (`OWNER/REPO`) |
| `read_all_repositories` | Reads of every repository, account-wide reads such as `search/issues`, and every GraphQL query |

`gh` reads with the signed-in account, and Shield can't tell whether a
repository is public. A listed owner includes its private repositories that the
account can open, and `read_all_repositories` includes every private repository
the account can open.

| Request, with `acme/web` in `repository` | `read_repositories: [example-org, example/tools]` | `read_all_repositories: true` |
| --- | --- | --- |
| `gh api repos/example-org/api/contents/README.md` | Allow | Allow |
| `gh api 'repos/example/tools/issues?state=all'` | Allow | Allow |
| `gh api repos/example/other` | Deny | Allow |
| `gh api search/issues?q=crash` | Ask | Allow |
| `gh api repos/example-org/api/issues -f title=x` | Deny | Deny |
| `gh issue list -R example-org/api` | Deny | Deny |

- A REST read is a GET on github.com with one endpoint. Put parameters in the
  endpoint, not in `-f` or `-F`. Fields, bodies and custom headers other than
  `Accept` are refused.
- A GraphQL query of another repository needs its owner listed. An `OWNER/REPO`
  entry covers REST endpoints only.
- `unlisted_reads` still asks about `repos/OWNER/REPO` endpoints that aren't
  listed. With `read_repositories` too, that includes `--paginate` and the
  other options of a plain GET.
- Writes, other `gh` commands and MCP tools stay limited to `repository`.

## Starting workflows

`gh workflow run` follows the new `workflow_runs` setting. It is `allow` by
default, so starting a workflow no longer asks. A started workflow can publish
or deploy, whatever its name: choose `ask` to review each start, as 0.11.28
did.

| Request | `allow` (default) | `ask` |
| --- | --- | --- |
| `gh workflow run ci.yml -R acme/web --ref main` | Allow | Ask |
| `gh workflow run deploy.yml -R acme/web` | Allow | Ask |
| `gh workflow run ci.yml -R acme/web -F notes=@notes.txt` | Ask | Ask |
| `gh workflow enable ci.yml -R acme/web` | Ask | Ask |
| `gh workflow disable ci.yml -R acme/web` | Ask | Ask |

An input written as `name=@path` sends a local file's content to the workflow,
so it asks with either value. Starting a workflow through `gh api` is still an
API write, which asks. With the `repository` setting, runs in other
repositories are still refused.

Everything else carries forward from [0.11.28](../0.11.28/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-repository-names.test.mjs`.
