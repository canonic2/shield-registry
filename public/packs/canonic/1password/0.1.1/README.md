# canonic/1password 0.1.1

Requires Shield `>=0.73.0, <1.0.0`. Literal assignments to these [CLI environment
variables](https://www.1password.dev/cli/environment-variables) require review in every profile:

- `OP_ACCOUNT` — Changes the selected 1Password account.
- `OP_CONFIG_DIR` — Changes the 1Password CLI configuration directory.
- `OP_CONNECT_HOST` — Changes the 1Password Connect server.
- `OP_CONNECT_TOKEN` — Overrides the 1Password Connect token.
- `OP_SESSION` — Sets the 1Password CLI session token.
- `OP_SERVICE_ACCOUNT_TOKEN` — Authenticates as a 1Password service account.

See [0.1.0](../0.1.0/README.md) for command and MCP coverage.
