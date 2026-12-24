// Independent expected decisions for Supabase 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

const names = ['resource_changes', 'data_reads'];
const mcp = (tool, args = {}) => ({input: {kind: 'mcp', server: 'supabase', tool, arguments: args, original_input: {}},
  mcp: {supabase: {transport: {type: 'http', url: 'https://mcp.supabase.com/mcp?project_ref=abcdefghijklmnopqrst'}, agents: {codex: 'supabase'}}}});

const changes = settingCases('changes', names, {fallback: 'ask', follows: [...bothForms([
  ['push', 'supabase db push', 'resource_changes'],
  ['push-dry', 'supabase db push --dry-run', 'resource_changes'],
  ['push-npx', 'npx supabase db push', 'resource_changes'],
  ['push-bunx', 'bunx supabase@latest db push --yes', 'resource_changes'],
  ['pull', 'supabase db pull', 'resource_changes'],
  ['up', 'supabase migration up', 'resource_changes'],
  ['config', 'supabase config push', 'resource_changes'],
  ['deploy', 'supabase functions deploy example', 'resource_changes'],
  ['deploy-ref', 'npx supabase functions deploy example --project-ref abcdefghijklmnopqrst', 'resource_changes'],
  ['branch', 'supabase branches create staging', 'resource_changes'],
  ['copy', 'supabase storage cp build/example.txt ss:///example/', 'resource_changes'],
  ['buckets', 'supabase seed buckets', 'resource_changes'],
]),
  ['mcp-migration', mcp('apply_migration', {name: 'add_widgets', query: 'create table widgets (id int)'}), 'resource_changes'],
  ['mcp-deploy', mcp('deploy_edge_function', {name: 'example', verify_jwt: true, files: []}), 'resource_changes'],
  ['mcp-branch', mcp('create_branch', {name: 'staging'}), 'resource_changes'],
], always: [...bothForms([
  // Local work and metadata.
  ['init', 'supabase init', 'allow'],
  ['start', 'supabase start', 'allow'],
  ['start-npx', 'npx supabase start', 'allow'],
  ['start-npx-yes', 'npx -y supabase@2.1.0 start', 'allow'],
  ['stop', 'supabase stop', 'allow'],
  ['status-workdir', 'supabase --workdir . status', 'allow'],
  ['serve', 'supabase functions serve --env-file supabase/functions/example.txt', 'allow'],
  ['test', 'supabase test db', 'allow'],
  ['types', 'npx supabase gen types typescript --local', 'allow'],
  ['types-linked', 'supabase gen types typescript --linked --schema public', 'allow'],
  ['diff', 'supabase db diff -f add_widgets', 'allow'],
  ['migrations', 'supabase migration list', 'allow'],
  ['inspect', 'supabase inspect db table-sizes', 'allow'],
  // Losing data, exposing a function, or running SQL.
  ['reset', 'supabase db reset', 'ask'],
  ['stop-delete', 'supabase stop --no-backup', 'ask'],
  ['query', 'supabase db query --file query.sql', 'ask'],
  ['down', 'supabase migration down', 'ask'],
  ['repair', 'supabase migration repair 20261123000000', 'ask'],
  ['remove', 'supabase storage rm ss:///example/key', 'ask'],
  ['deploy-public', 'supabase functions deploy example --no-verify-jwt', 'ask'],
  ['deploy-prune', 'supabase functions deploy --prune', 'ask'],
  ['roles', 'supabase db push --include-roles', 'ask'],
  ['branch-credentials', 'supabase branches get staging', 'ask'],
  ['init-force', 'supabase init --force', 'ask'],
  ['link', 'supabase link --project-ref abcdefghijklmnopqrst', 'ask'],
  ['project', 'supabase projects create example', 'ask'],
  // Another database, account or folder.
  ['test-url', 'supabase test db --db-url postgresql://example.test/postgres', 'ask'],
  ['test-linked', 'supabase test db --linked', 'ask'],
  ['diff-url', 'supabase db diff --db-url=postgresql://example.test/postgres', 'ask'],
  ['profile', 'supabase --profile other start', 'ask'],
  ['debug', 'supabase start --debug', 'ask'],
  ['workdir', 'supabase --workdir /outside start', 'ask'],
  ['workdir-attached', 'supabase --workdir=/outside start', 'ask'],
  ['env-outside', 'supabase functions serve --env-file /outside/runtime.env', 'ask'],
  ['env-attached', 'supabase functions serve --env-file=/outside/runtime.env', 'ask'],
  ['env-protected', 'supabase functions serve --env-file .env', 'ask'],
  ['copy-outside', 'supabase storage cp /outside/input ss:///example/', 'ask'],
  ['copy-environment', 'supabase storage cp .env ss:///example/', 'ask'],
  ['dump-outside', 'supabase db dump -f /outside/export.sql', 'ask'],
  ['dump-attached', 'supabase db dump --file=/outside/export.sql', 'ask'],
  ['unknown', 'supabase future-command', 'ask'],
  // Refusals.
  ['push-linked', 'supabase db push --linked', 'deny'],
  ['push-remote', 'supabase db push --remote=staging', 'deny'],
  ['push-url', 'supabase db push --db-url postgresql://example.test/postgres', 'deny'],
  ['push-url-file', 'supabase db push --linked --file=/outside/example.sql', 'deny'],
  ['push-workdir', 'supabase --workdir /outside db push --linked', 'deny'],
  ['reset-linked', 'supabase db reset --linked', 'deny'],
  ['secrets', 'supabase secrets set --env-file=/outside/runtime.env', 'deny'],
  ['function-delete', 'supabase functions delete example', 'deny'],
  ['branch-delete', 'supabase branches delete staging', 'deny'],
  ['branch-pause', 'supabase branches pause staging --x=/outside', 'deny'],
  ['stack-destroy', 'supabase stack destroy', 'deny'],
  ['login', 'supabase login', 'deny'],
  // The same through a package runner, which other packs may allow.
  ['help-npx', 'npx supabase db push --help', 'allow'],
  ['reset-bunx', 'bunx supabase db reset', 'ask'],
  ['query-npx', 'npx supabase db query --file query.sql', 'ask'],
  ['unknown-bunx', 'bunx supabase future-command', 'ask'],
  ['url-bunx', 'bunx supabase test db --db-url postgresql://example.test/postgres', 'ask'],
  ['outside-bunx', 'bunx supabase db dump --file=/outside/export.sql', 'ask'],
  ['push-linked-npx', 'npx supabase db push --linked', 'deny'],
  ['reset-linked-bunx', 'bunx supabase db reset --linked', 'deny'],
  ['secrets-bunx', 'bunx supabase@latest secrets list', 'deny'],
  ['project-delete-npx', 'npx --yes supabase projects delete abcdefghijklmnopqrst', 'deny'],
]),
  ['mcp-account', mcp('list_projects'), 'allow'],
  ['mcp-tables', mcp('list_tables'), 'allow'],
  ['mcp-sql', mcp('execute_sql', {query: 'select 1'}), 'ask'],
  ['mcp-public', mcp('deploy_edge_function', {name: 'example', verify_jwt: false, files: []}), 'ask'],
  ['mcp-project', mcp('create_project', {name: 'example'}), 'ask'],
  ['mcp-cost', mcp('confirm_cost', {type: 'branch'}), 'ask'],
  ['mcp-reset', mcp('reset_branch', {branch_id: 'example'}), 'deny'],
  ['mcp-secret', mcp('create_edge_function_secret', {name: 'example'}), 'deny'],
]});

const reads = settingCases('reads', names, {follows: [...bothForms([
  ['logs', 'supabase logs', 'data_reads'],
  ['dump', 'supabase db dump -f supabase/schema.sql', 'data_reads'],
  ['dump-npx', 'npx supabase db dump --linked', 'data_reads'],
]),
  ['mcp-logs', mcp('get_logs', {service: 'api'}), 'data_reads'],
  ['mcp-function', mcp('get_edge_function', {function_slug: 'example'}), 'data_reads'],
], always: []});

export const actionSettingCases = {schema_version: 2, cases: [...changes.cases, ...reads.cases]};

/** Retained cases that are now allowed. */
export const nowAllowed = [
  'cli-19-start', 'cli-21-status', 'cli-34-test', 'cli-37-test', 'cli-39-gen', 'cli-40-gen', 'cli-48-db', 'cli-79-db', 'cli-80-functions',
  'cli-81-test', 'cli-82-test', 'cli-83-stack', 'cli-84-stack', 'cli-85-stack', 'cli-88-stack', 'cli-89-stack', 'cli-90-stack', 'cli-91-stack',
  'cli-94-services', 'cli-95-whoami', 'cli-96-migration', 'cli-97-functions', 'cli-98-branches', 'cli-100-storage', 'cli-102-db',
  'cli-103-inspect', 'cli-104-logs', 'cli-105-config', 'cli-106-config', 'cli-123-completion',
  'get_logs', 'query_logs', 'get_edge_function', 'get_notebook', 'list_projects', 'get_project', 'list_organizations', 'get_organization', 'get_cost',
].map(name => `${name}-recommended`)
  .concat('database-code-plain', 'database-code-file', 'database-code-local', 'database-code-unknown');
