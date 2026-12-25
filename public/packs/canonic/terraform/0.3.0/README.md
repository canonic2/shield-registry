# Terraform permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

Planning and inspection run in the approved write folders without asking:

```sh
terraform init
terraform plan -out=build/saved.plan
terraform -chdir=infra validate
terraform state list
```

These run provider and module code that the project declares, with your cloud
credentials.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | `apply`, `import`, `refresh`, `taint`, `untaint`, `state mv`, and `test`, which can create real resources |

Unlike most settings, this one asks by default, because it changes real
infrastructure. With `allow`, an `apply` can still replace or delete resources
when the configuration or a saved plan says so. Shield does not read plans.

## Asks with any setting

- `destroy`, which the Baseline pack refuses, and `apply -destroy`;
- `state rm`, `state push`, `force-unlock`, `workspace delete`, and moving
  state with `init -migrate-state`;
- commands that can print secrets: `output` for one value or as JSON,
  `show -json`, `state pull` and `console`;
- a file or `-chdir` folder outside the approved folders, or a protected file;
- signing in or out, inline `TF_CLI_ARGS` options, and commands this pack does
  not name.

Regenerate with `npm run build:pack -- terraform`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/iac/iac-action-settings.test.mjs`.
