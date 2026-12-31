# canonic/github 0.11.34

`gh api` GET requests now accept `--allow-escape-sequences` in any position,
not only for completed job logs. The flag only lets `gh` print terminal escape
sequences from the response and does not change the HTTP method, host,
repository or endpoint.

```sh
gh api --allow-escape-sequences repos/acme/app/actions/runs/123
gh api repos/acme/app/issues --allow-escape-sequences --paginate
```

Repository scope checks (including `read_repositories` and
`read_all_repositories`), writes (`-X POST` or `-f` without `-X GET`), custom
headers and other hosts keep their existing decisions.

Other decisions follow [0.11.33](../0.11.33/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-api-escape-sequences.test.mjs`.
