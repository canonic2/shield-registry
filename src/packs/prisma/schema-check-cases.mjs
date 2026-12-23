// Expected decisions for Prisma's schema checks, written from the Prisma CLI
// reference and the reported requests rather than from the rules.
const diff = ['prisma', 'migrate', 'diff'];
const files = ['--from-schema', 'a.prisma', '--to-schema', 'b.prisma'];
const rows = [
  ['validate', ['prisma', 'validate'], 'allow'],
  ['validate-schema', ['npx', 'prisma', 'validate', '--schema', 'prisma/schema.prisma'], 'allow'],
  ['validate-schema-equals', ['npx', 'prisma', 'validate', '--schema=prisma/schema.prisma'], 'allow'],
  ['validate-runner-flag', ['npx', '-y', 'prisma', 'validate'], 'allow'],
  ['validate-npm', ['npm', 'exec', '--', 'prisma', 'validate'], 'allow'],
  ['validate-pnpm', ['pnpm', 'prisma', 'validate'], 'allow'],
  ['validate-pnpm-exec', ['pnpm', 'exec', 'prisma', 'validate'], 'allow'],
  ['validate-yarn', ['yarn', 'prisma', 'validate'], 'allow'],
  ['validate-bunx', ['bunx', 'prisma', 'validate'], 'allow'],
  ['validate-bun', ['bun', 'x', 'prisma7', 'validate'], 'allow'],
  ['validate-outside', ['npx', 'prisma', 'validate', '--schema', '/outside/schema.prisma'], 'ask'],
  ['validate-credentials', ['npx', 'prisma', 'validate', '--schema', '.aws/credentials'], 'ask'],
  ['validate-config', ['npx', 'prisma', 'validate', '--config', 'other.config.ts'], 'ask'],
  ['validate-version', ['npx', 'prisma@7.10.1', 'validate'], 'ask'],
  ['validate-dlx', ['pnpm', 'dlx', 'prisma', 'validate'], 'ask'],
  ['validate-other-package', ['npx', 'prisma-evil', 'validate'], 'ask'],
  ['validate-package-option', ['npx', '--package', 'acme', 'prisma', 'validate'], 'ask'],
  ['diff', ['npx', ...diff, ...files, '--script'], 'allow'],
  ['diff-exit-code', [...diff, ...files, '--exit-code'], 'allow'],
  ['diff-from-empty', [...diff, '--from-empty', '--to-schema', 'b.prisma', '--script'], 'allow'],
  ['diff-datamodel', [...diff, '--from-schema-datamodel', 'a.prisma', '--to-schema-datamodel', 'b.prisma', '--script'], 'allow'],
  ['diff-output', [...diff, ...files, '--script', '--output', 'change.sql'], 'allow'],
  ['diff-output-git', [...diff, ...files, '--script', '-o', '.git/config'], 'ask'],
  ['diff-output-shield', [...diff, ...files, '--script', '--output=.shield/config.yml'], 'ask'],
  ['diff-output-outside', [...diff, ...files, '--script', '-o', '/outside/change.sql'], 'ask'],
  ['diff-outside', [...diff, '--from-schema', '/outside/a.prisma', '--to-schema', 'b.prisma'], 'ask'],
  ['diff-from-url', ['npx', ...diff, '--from-url', 'postgresql://example.com/example', '--to-schema', 'b.prisma', '--script'], 'ask'],
  ['diff-to-url', [...diff, '--from-schema', 'a.prisma', '--to-url', 'postgresql://example.com/example'], 'ask'],
  ['diff-migrations', [...diff, '--from-migrations', 'prisma/migrations', '--to-schema', 'b.prisma'], 'ask'],
  ['diff-shadow', [...diff, ...files, '--shadow-database-url', 'postgresql://example.com/shadow'], 'ask'],
  ['diff-datasource', [...diff, '--from-schema-datasource', 'a.prisma', '--to-schema', 'b.prisma'], 'ask'],
  ['diff-config-datasource', [...diff, '--from-config-datasource', '--to-schema', 'b.prisma'], 'ask'],
  ['generate', ['npx', 'prisma', 'generate', '--schema', 'draft/schema.prisma'], 'allow'],
  ['generate-named', ['npx', 'prisma', 'generate', '--schema', 'draft/schema.prisma', '--generator', 'client'], 'allow'],
  ['generate-outside', ['npx', 'prisma', 'generate', '--schema', '/outside/schema.prisma'], 'ask'],
  ['generate-default', ['npx', 'prisma', 'generate'], 'ask'],
  ['generate-sql', ['npx', 'prisma', 'generate', '--schema', 'draft/schema.prisma', '--sql'], 'ask'],
  ['deploy', ['npx', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'], 'ask'],
  ['push', ['npx', 'prisma', 'db', 'push', '--schema', 'prisma/schema.prisma'], 'ask'],
  ['reset', ['npx', 'prisma', 'migrate', 'reset', '--schema', 'prisma/schema.prisma'], 'deny'],
];

/** The new decision of a retained row, or undefined when it keeps its own. */
export const changedDecision = row => row.argv?.join(' ') === 'prisma validate' ? 'allow' : undefined;

export const schemaCheckCases = {schema_version: 2,
  cases: rows.map(([name, argv, expected]) => ({name: `schema-check-${name}`, argv, expected}))};

/** Commands and their decisions through the hook, with `scratch` in the agent's temporary folder. */
export const hookRows = ({scratch, outside}) => [
  [`npx prisma validate --schema ${scratch}/schema.prisma`, 'allow'],
  [`npx prisma migrate diff --from-schema ${scratch}/a.prisma --to-schema ${scratch}/b.prisma --script`, 'allow'],
  [`cd ${scratch} && npx prisma migrate diff --from-schema a.prisma --to-schema b.prisma --script > change.sql`, 'allow'],
  [`npx prisma generate --schema ${scratch}/schema.prisma`, 'allow'],
  [`npx prisma validate --schema ${outside}`, 'ask'],
  [`npx prisma migrate deploy --schema ${scratch}/schema.prisma`, 'ask'],
  [`npx prisma db push --schema ${scratch}/schema.prisma`, 'ask'],
  [`npx prisma migrate diff --from-url postgresql://example.com/example --to-schema ${scratch}/b.prisma --script`, 'ask'],
  ['npx prisma migrate reset', 'deny'],
];
