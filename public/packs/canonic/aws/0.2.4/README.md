# canonic/aws 0.2.4

Requires Shield `>=0.79.0, <1.0.0`. Builds on [0.2.3](../0.2.3/README.md)
and keeps its policy, fixtures and Codex executable prefix.

## Allowed profiles

`allowed_profiles` lists the only AWS profiles agents may use. AWS CLI commands
that reach an account must name one with `--profile`. A missing, unlisted or
repeated mixed profile is denied. Help, `--version`, `configure list-profiles`
and commands for the configured `local_endpoint` stay available. Bound MCP API
calls need one reviewed connector profile from the list. A profile listed in
both `allowed_profiles` and `blocked_profiles` stays blocked. Passing the check
keeps each command's ordinary decision.

## Read-only profiles

`read_only_profiles` lists profiles whose account data and configuration
agents may read without approval in Loose and Recommended. These include log
events, Logs Insights queries and their results, Athena and CloudTrail query
results, DynamoDB reads, findings, and configuration such as Lambda function
settings and ECS task definitions. Strict still asks.

The command must name a listed profile with `--profile`. A profile from
`AWS_PROFILE` or the default profile does not count. A command with
`--endpoint-url`, `--ca-bundle` or `--no-verify-ssl` keeps its ordinary
decision. Reads that change state keep their review: `sqs receive-message`,
`stepfunctions get-activity-task` and `qconnect get-next-message`. So do
changes, secrets, downloads, execution and access changes.

The setting records that the project lets agents read what the profile can
see. It cannot make a profile read-only: AWS IAM decides that. List only
profiles whose credentials are limited to reads. To also stop agents using
any other profile, list them in `allowed_profiles` too.

Regenerate with `npm run build:pack -- aws`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-read-only-profiles.test.mjs`.
