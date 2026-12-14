# canonic/opensearch-elasticsearch 0.1.1

## Codex CLI approval

Every declared CLI tool and literal launcher alias has an executable prefix.
This changes Codex's approval handoff; command rules, profile decisions, path
checks, settings, MCP permissions and retained fixtures are unchanged.

Shield publishes the Codex executable prefixes `["elastic"]`, `["elastic.exe"]`, `["elasticsearch"]`, `["elasticsearch-certgen"]`, `["elasticsearch-certgen.exe"]`, `["elasticsearch-certutil"]`, `["elasticsearch-certutil.exe"]`, `["elasticsearch-create-enrollment-token"]`, `["elasticsearch-create-enrollment-token.exe"]`, `["elasticsearch-croneval"]`, `["elasticsearch-croneval.exe"]`, `["elasticsearch-keystore"]`, `["elasticsearch-keystore.exe"]`, `["elasticsearch-node"]`, `["elasticsearch-node.exe"]`, `["elasticsearch-plugin"]`, `["elasticsearch-plugin.exe"]`, `["elasticsearch-reconfigure-node"]`, `["elasticsearch-reconfigure-node.exe"]`, `["elasticsearch-reset-password"]`, `["elasticsearch-reset-password.exe"]`, `["elasticsearch-saml-metadata"]`, `["elasticsearch-saml-metadata.exe"]`, `["elasticsearch-setup-passwords"]`, `["elasticsearch-setup-passwords.exe"]`, `["elasticsearch-shard"]`, `["elasticsearch-shard.exe"]`, `["elasticsearch-sql-cli"]`, `["elasticsearch-sql-cli.exe"]`, `["elasticsearch-syskeygen"]`, `["elasticsearch-syskeygen.exe"]`, `["elasticsearch-users"]`, `["elasticsearch-users.exe"]`, `["elasticsearch.exe"]`, `["opensearch"]`, `["opensearch-cli"]`, `["opensearch-cli.exe"]`, `["opensearch-keystore"]`, `["opensearch-keystore.exe"]`, `["opensearch-node"]`, `["opensearch-node.exe"]`, `["opensearch-plugin"]`, `["opensearch-plugin.exe"]`, `["opensearch.exe"]` when it
publishes native rules for this pack in an explicit-policy project. The
projection omits narrower prefixes for the same executable spelling. Codex can
run a matching CLI command outside its sandbox after Shield checks the full invocation. Calls that lack
a complete policy Allow stay with Shield for review or are refused.
MCP policy continues to decide each tool call by its matched connection,
tool and arguments, including when Codex requests approval.

Prefixes use literal basenames and existing reviewed `~/` executable paths.
Absolute paths and project-relative launcher paths retain their existing host
approval behavior. Command execution still follows the pack's policy, including
its reviews, refusals and any separate execution-trust settings.

Requires Shield `>=0.85.0, <1.0.0` with the declared capabilities.
See [0.1.0](../0.1.0/README.md) for the complete tool policy.

Regenerate with `npm run build:pack -- opensearch-elasticsearch`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/cli-prefix-coverage.test.mjs`.
