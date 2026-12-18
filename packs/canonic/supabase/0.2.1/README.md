# Supabase permissions 0.2.1

Requires Shield `>=0.88.0, <1.0.0`. Shield no longer supports local
database verification through `supabase-test-db-v1` or
`supabase_test_db`. This pack has no `test_db_container` setting.
When updating from 0.2.0, remove that setting from local pack configuration.
`supabase test db` asks because it executes database code; a previously
reviewed container ID no longer grants automatic permission. Options, selected
paths and remote database forms continue to ask through the existing CLI rules.

Other policy, hosted read-only SQL configuration, inventory and retained CLI/MCP
compatibility follow [0.2.0](../0.2.0/README.md). No Supabase interface is retired;
the three subsequent published feature release retention window is unchanged.
The verifier removal is a Shield compatibility migration, not CLI retirement.

Regenerate with `npm run build:pack -- supabase`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs`.
