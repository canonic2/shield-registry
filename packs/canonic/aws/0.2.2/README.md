# canonic/aws 0.2.2

Requires Shield `>=0.73.0, <1.0.0`.

Codex's sandbox blocks the network, so Codex asked for access again on AWS CLI
commands Shield had already allowed, such as
`aws sts get-caller-identity --profile acme-read-only`. This release publishes
the Codex prefixes `aws SERVICE` by default, for each of the 461 AWS CLI v2
services, so Codex runs the AWS commands Shield allows outside its sandbox
without asking.

The prefixes cover `aws`, `/bin/aws`, `/usr/bin/aws`, `/usr/local/bin/aws` and
`/opt/homebrew/bin/aws`. AWS reads are matched by pattern (`describe-*`,
`list-*`, `get-*` and similar operations in any service), which a literal
prefix can't express, so each prefix ends at the service. A prefix matches the
command's first words: put `--profile`, `--region` and other global options
after the service, as in `aws ecs describe-services --cluster api --profile
acme-read-only`. With a global option before the service, Codex still asks for
network access.

Shield still decides each full command, and no decision changes. The required
and blocked profiles, allowed regions and local emulator settings still apply:
with `profile` set, `aws sts get-caller-identity --profile acme-prod` is still
denied. In Codex, a command a prefix covers can't be asked about: the AWS
commands Shield asks about, such as `aws s3 rm`, are refused instead, and the
agent can request a one-time approval.

To keep Codex's sandbox approval for AWS commands, turn the prefixes off:

```sh
shield pack configure canonic/aws --set codex_host_aws_cli=disabled
```

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes.

See [0.2.1](../0.2.1/README.md) for other decisions.

Generate with `node scripts/build-aws-codex-prefix.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/aws-codex-prefix.test.mjs`.
