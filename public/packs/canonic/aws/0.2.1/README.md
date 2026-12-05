# canonic/aws 0.2.1

Requires Shield `>=0.73.0, <1.0.0`. Literal assignments to these [CLI environment
variables](https://docs.aws.amazon.com/cli/latest/userguide/cli-configure-envvars.html) require review in every profile:

- `AWS_CONFIG_FILE` — Changes the AWS CLI configuration file.
- `AWS_SHARED_CREDENTIALS_FILE` — Changes the AWS CLI credentials file.
- `AWS_ACCESS_KEY_ID` — Overrides the AWS access key ID.
- `AWS_SECRET_ACCESS_KEY` — Overrides the AWS secret access key.
- `AWS_SESSION_TOKEN` — Overrides the AWS session token.
- `AWS_PROFILE` — Changes the AWS configuration profile.
- `AWS_ENDPOINT_URL` — Overrides the AWS service endpoint.
- `AWS_ENDPOINT_URL_*` — Overrides the endpoint for an AWS service.

See [0.2.0](../0.2.0/README.md) for command and MCP coverage.
