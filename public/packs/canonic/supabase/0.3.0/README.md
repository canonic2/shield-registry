# canonic/supabase 0.3.0

Requires Shield `>=0.88.0, <1.0.0`. The MCP connection setup, the
`read_only_sql` and `lint_db_url` settings and the refusals are those of
[0.2.2](../0.2.2/README.md).

## Allowed by default

Local development runs in the approved write folders without asking, directly
or through `npx` and `bunx`: `supabase init`, `start`, `stop`, `status`,
`functions serve`, `functions new`, `test db`, `gen types`, `db diff` and
`migration new`. So does reading metadata of a hosted project, such as
`migration list`, `functions list`, `storage ls` and `inspect`, and the MCP
account tools. `start` and `status` print the keys of the local stack.

## Settings

| Setting | Default | Covers |
| --- | --- | --- |
| `resource_changes` | `ask` | `db push`, `db pull`, `migration up`, `config push`, `functions deploy`, creating and updating branches, `seed buckets`, `storage cp` and `mv`, `notebooks push`; the MCP tools `apply_migration`, `deploy_edge_function`, `update_storage_config`, `create_branch`, `merge_branch`, `rebase_branch` and `create_notebook` |
| `data_reads` | `allow` | `logs`, `stack logs` and `db dump`; the MCP tools `get_logs`, `query_logs`, `get_edge_function` and `get_notebook` |

With `resource_changes: allow`, `db push` and `apply_migration` can drop tables
when a migration says so. Shield does not read migrations. `db push` uses the
linked project, which can be production. Naming a hosted target with
`--linked`, `--remote` or `--project-ref` stays refused.

## Asks with any setting

- `db query` and the MCP tool `execute_sql`, except on a connection in
  `read_only_sql`;
- `db reset`, `stop --no-backup`, `migration down`, `repair` and `squash`;
- `db lint`, except on `lint_db_url`;
- `functions deploy` with `--no-verify-jwt` or `--prune`, and `storage rm`;
- creating projects and organizations, confirming costs, and running notebooks;
- `branches get` and `gen keys`, which show credentials;
- `link`, `bootstrap`, and other commands that replace project files;
- `--db-url`, passwords, `--profile` and `--debug`;
- files outside the approved folders, protected files, and unknown commands.

Regenerate with `npm run build:pack -- supabase`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/supabase/supabase-action-settings.test.mjs`.
