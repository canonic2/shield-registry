# canonic/aws-cdk-sam 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

## Allowed by default

Local work runs in the approved write folders without asking: `cdk synth`,
`cdk diff`, `cdk ls`, `cdk init`, `sam build`, `sam validate`,
`sam local invoke` and `sam local start-api`. These run the project's own
code, and some read your AWS account.

## Settings

The AWS pack has the same settings, so one answer covers both.

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | `cdk deploy`, `import`, `publish-assets`, `refactor`, `rollback` and `watch`; `sam deploy`, `package`, `publish` and `sync` |
| `data_reads` | `allow` | `sam logs` and `sam traces` |

With `resource_changes: allow`, a deploy can still replace or delete resources
when the app says so. Shield does not read templates.

## Asks with any setting

- `cdk bootstrap` and `sam pipeline bootstrap`, which create roles;
- `--require-approval never`, `--role-arn`, `cdk --build`, and `--app` with a
  command;
- `sam remote`, `sam init --location`, following logs, and a local API that
  listens on the network;
- files outside the approved folders, protected files, and unknown commands.

`cdk destroy`, `cdk gc`, `cdk orphan` and `sam delete` stay refused.

Regenerate with `npm run build:pack -- aws-cdk-sam`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws-cdk-sam/aws-cdk-sam-action-settings.test.mjs`.
