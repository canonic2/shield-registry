# canonic/aws 0.4.0

Requires Shield `>=0.87.0, <1.0.0`. Adds two settings to
[0.3.0](../0.3.0/README.md). The profile, region, endpoint and MCP rules are
unchanged.

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | Operations that create, change, start or stop resources, `cloudformation deploy`, `s3 mb`, `ddb put`, and `s3 cp` and `s3 sync` in either direction |
| `data_reads` | `allow` | DynamoDB items, CloudWatch logs, CloudTrail events, Athena, Redshift and Timestream results, Step Functions history, GuardDuty and Security Hub findings |

With `resource_changes: allow`, a CloudFormation deploy can still replace or
delete resources and create roles when its template says so. Shield does not
read templates.

## Asks with any setting

- Deleting or terminating resources, `s3 rm`, `s3 mv` and `s3 sync --delete`;
- IAM, policies, grants, sharing, and `s3 cp` with `--acl` or `--grants`;
- purchases, and turning off CloudTrail, GuardDuty and similar protection;
- running code or commands, such as `lambda invoke` and `ssm send-command`;
- reads that commonly show secrets or consume a message, such as
  `lambda get-function-configuration` and `sqs receive-message`. A profile in
  `read_only_profiles` still allows most of them;
- files outside the approved folders, protected files, and custom endpoints.

Commands that return secrets or credentials stay refused.

If `read_only_profiles` is set, `data_reads` applies to those profiles only.
Reading with another profile asks, as before.

Regenerate with `npm run build:pack -- aws`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-action-settings.test.mjs`.
