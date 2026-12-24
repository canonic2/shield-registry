// Independent expected decisions for Prisma 0.4.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

export const actionSettingCases = settingCases('changes', ['resource_changes'], {fallback: 'ask', follows: bothForms([
  ['deploy', 'prisma migrate deploy', 'resource_changes'],
  ['deploy-npx', 'npx prisma migrate deploy --schema prisma/schema.prisma', 'resource_changes'],
  ['deploy-bunx', 'bunx prisma migrate deploy', 'resource_changes'],
  ['dev', 'npx prisma migrate dev --name add_widgets', 'resource_changes'],
  ['dev-create', 'pnpm exec prisma migrate dev --create-only --name=add_widgets', 'resource_changes'],
  ['dev-create-pnpm', 'pnpm prisma migrate dev --create-only --name=add_widgets', 'resource_changes'],
  ['push', 'npx prisma db push', 'resource_changes'],
  ['push-yarn', 'yarn prisma db push --skip-generate', 'resource_changes'],
  ['seed', 'npx prisma db seed', 'resource_changes'],
]), always: bothForms([
  // Local work.
  ['generate', 'prisma generate', 'allow'],
  ['generate-npx', 'npx prisma generate', 'allow'],
  ['generate-yes', 'npx -y prisma generate --no-hints', 'allow'],
  ['generate-bunx', 'bunx prisma generate', 'allow'],
  ['generate-pnpm', 'pnpm prisma generate --config prisma.config.ts', 'allow'],
  ['generate-pnpm-exec', 'pnpm exec prisma generate', 'allow'],
  ['format', 'npx prisma format --check', 'allow'],
  ['init', 'npx prisma init --datasource-provider sqlite', 'allow'],
  ['status', 'npx prisma migrate status', 'allow'],
  ['pull', 'npx prisma db pull --print', 'allow'],
  ['help', 'npx prisma migrate --help', 'allow'],
  ['version', 'npx prisma --version', 'allow'],
  // Any SQL, another database, or a hosted service.
  ['execute', 'npx prisma db execute --file query.sql', 'ask'],
  ['resolve', 'npx prisma migrate resolve --applied example', 'ask'],
  ['push-url', 'npx prisma db push --url postgresql://example.test/postgres', 'ask'],
  ['pull-url', 'npx prisma db pull --url=postgresql://example.test/postgres', 'ask'],
  ['init-hosted', 'npx prisma init --db', 'ask'],
  ['studio', 'npx prisma studio', 'ask'],
  ['hosted', 'npx prisma postgres create example', 'ask'],
  ['unknown', 'npx prisma future-command', 'ask'],
  ['unknown-option', 'npx prisma migrate deploy --future', 'ask'],
  // Another release or package.
  ['other-version', 'npx prisma@7.10.1 migrate deploy', 'ask'],
  ['download', 'pnpm dlx prisma migrate deploy', 'ask'],
  // Files elsewhere.
  ['schema-outside', 'npx prisma generate --schema /outside/schema.prisma', 'ask'],
  ['schema-attached', 'npx prisma migrate deploy --schema=/outside/schema.prisma', 'ask'],
  ['schema-protected', 'npx prisma format --schema .git/config', 'ask'],
  ['config-outside', 'npx prisma migrate deploy --config ../prisma.config.ts', 'ask'],
  ['config-attached', 'npx prisma generate --config=/outside/prisma.config.ts', 'ask'],
  ['output-outside', 'npx prisma init --output /outside/client', 'ask'],
  // Refusals.
  ['reset', 'npx prisma migrate reset', 'deny'],
  ['reset-force', 'bunx prisma migrate reset --force', 'deny'],
  ['reset-help', 'npx prisma migrate reset --help', 'deny'],
  ['reset-config', 'npx prisma migrate reset --config=/outside/prisma.config.ts', 'deny'],
  ['push-loss', 'npx prisma db push --accept-data-loss', 'deny'],
  ['push-reset', 'prisma db push --force-reset --schema prisma/schema.prisma', 'deny'],
  ['delete', 'npx prisma project delete example', 'deny'],
])});

/** Retained cases that are now allowed. */
export const nowAllowed = [
  // init, generate, format, version, db pull, migrate status, contract and migration reads
  ...[0, 3, 5, 7, 10, 16, 20, 22, 28, 29, 30, 31, 32].map(index => `operation-${index}-recommended`),
  // Every route except a named version and `dlx`.
  ...[0, 1, 2, 4, 5, 6, 7, 9, 10, 12, 13].map(index => `route-${index}-generate-recommended`),
  // --help, --version and -v
  ...[16, 17, 18].map(index => `extra-${index}-recommended`),
  'schema-check-validate-config', 'schema-check-generate-default', 'schema-check-generate-sql',
];
