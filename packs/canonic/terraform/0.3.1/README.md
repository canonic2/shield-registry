# Terraform permissions 0.3.1

Requires Shield `>=0.87.0, <1.0.0`.

## Resolved `-chdir=DIR` folders

`terraform -chdir=DIR ...` is now declared as a leading directory option
(`directory-options-v1`). Shield resolves both relative and absolute `-chdir`
paths (including folders inside the project or another approved write folder)
and applies the pack's rules from that folder:

```sh
terraform -chdir=/path/to/project/infra/network fmt -check -recursive
terraform -chdir=infra/network validate
```

Folders outside approved write roots, protected directories (`.git`, `.shield`,
`.env`, etc.), repeated `-chdir` options, and outside file arguments such as
`-var-file=/outside/prod.tfvars` continue to ask.

## Mocked module tests (`mocked_test_modules`)

Adds an optional `mocked_test_modules` list setting (unset by default) naming
relative module folders whose tests use only `mock_provider` blocks:

- When configured, `terraform test` with reporting and selection options
  (`-no-color`, `-verbose`, `-json`, `-filter=FILE`, `-filter FILE`) runs in
  those exact folders (directly or via `-chdir`) only when no cloud provider
  credentials are set in the environment.
- Unlisted folders, `-var`/`-var-file`/`-cloud-run`, parent or absolute
  `-filter` paths, and requests with cloud credential environment variables
  continue to ask (unless `resource_changes` is set to `allow`).

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- terraform`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-chdir-and-mocked-tests.test.mjs`.
