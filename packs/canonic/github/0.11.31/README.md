# canonic/github 0.11.31

You can download workflow artifacts without configuring the optional
`repository` list. Name the repository and a numbered run, for example

```sh
gh run download 123456789 -R acme/web --dir evidence
```

If you set `repository`, downloads still require a listed repository. Use
`OWNER/REPO` without a hostname. Downloads extract files, so choose an approved
writable subfolder away from Git, Shield and agent settings. To select a single
artifact, pass its exact name with `--name` and a destination with `--dir`.

All other decisions follow [0.11.30](../0.11.30/README.md).

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-artifact-downloads.test.mjs`.
