// #168. Move artisan migrate:rollback out of the blanket Deny list so help
// and --pretend are allowed, --force and production/--env ask, and local
// rollbacks follow the migration_rollbacks setting (allow by default, ask to review).
import {actionSetting, asks, findEntry, settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

export const migrationRollbackSetting = actionSetting(
  'Let the agent roll back local Laravel migrations without asking?',
  'Whether php artisan migrate:rollback asks first, through PHP, Artisan or Sail. Help and --pretend are always allowed; --force, --env and production environments ask with either value. migrate:fresh, migrate:refresh, migrate:reset and db:wipe stay denied.',
);

export const rollbackRules = ['php-migrate-rollback', 'artisan-migrate-rollback', 'sail-migrate-rollback'];

const leadingFlags = ['-q', '--quiet', '-v', '--verbose', '-n', '--no-interaction', '--ansi', '--no-ansi'];

export function migrationRollbacks(pack) {
  pack.settings = {...pack.settings, migration_rollbacks: migrationRollbackSetting};
  if (!pack.capabilities.includes('interleaved-leading-v1')) pack.capabilities.push('interleaved-leading-v1');
  const tools = [
    ['php', [{one_of: ['artisan', './artisan']}]],
    ['artisan', []],
    ['sail', ['artisan']],
  ];
  for (const [tool, prefix] of tools) {
    const destructive = findEntry(pack.rules, `${tool}-destructive-artisan`);
    destructive.conditions.arguments.any_of = destructive.conditions.arguments.any_of.filter(token => token !== 'migrate:rollback');
    destructive.reason = 'Review database reset or deletion, key rotation, decrypted secrets and queue deletion.';
    const production = findEntry(pack.rules, `${tool}-production`);
    if (!production.conditions.arguments.any_of.includes('--env')) production.conditions.arguments.any_of.push('--env');
    pack.rules.push({
      id: `${tool}-migrate-rollback`,
      when: asks('migration_rollbacks'),
      decision: 'ask',
      reason: 'Review rolling back Laravel migrations. Use --pretend to inspect the SQL without changing the database.',
      conditions: {
        domain: 'argv',
        executable: structuredClone(destructive.conditions.executable),
        arguments: {
          kind: 'options',
          prefix: [...prefix, 'migrate:rollback'],
          leading: {flags: leadingFlags, values: tool === 'php' ? ['-d', '--define'] : [], interleaved: true},
          flags: ['--pretend', '--help', '-h', ...leadingFlags],
          values: [],
          operands: true,
          unknown_options: 'skip',
          forbid: ['--pretend', '--help', '-h'],
        },
      },
    });
  }
}

export const rollbackCases = settingCases('rollback', ['migration_rollbacks'], {
  follows: bothForms([
    ['php-step', 'php artisan migrate:rollback --step=1', 'migration_rollbacks'],
    ['php-plain', 'php artisan migrate:rollback', 'migration_rollbacks'],
    ['php-batch', 'php artisan migrate:rollback --batch=2', 'migration_rollbacks'],
    ['php-quiet', 'php artisan -q migrate:rollback --step=1', 'migration_rollbacks'],
    ['artisan-step', './artisan migrate:rollback --step=1', 'migration_rollbacks'],
    ['sail-step', 'sail artisan migrate:rollback --step=1', 'migration_rollbacks'],
  ]),
  always: [
    ...bothForms([
      ['php-pretend', 'php artisan migrate:rollback --pretend', 'allow'],
      ['php-pretend-step-eq', 'php artisan migrate:rollback --step=1 --pretend', 'allow'],
      ['php-pretend-step-sep', 'php artisan migrate:rollback --step 1 --pretend', 'allow'],
      ['php-pretend-step-flag', 'php artisan migrate:rollback --step --pretend', 'allow'],
      ['php-help-sub', 'php artisan help migrate:rollback', 'allow'],
      ['php-help-flag', 'php artisan migrate:rollback --help', 'allow'],
      ['php-help-short', 'php artisan migrate:rollback -h', 'allow'],
      ['php-help-leading', 'php artisan --help migrate:rollback', 'allow'],
      ['artisan-pretend', './artisan migrate:rollback --pretend', 'allow'],
      ['artisan-help', './artisan help migrate:rollback', 'allow'],
      ['sail-pretend', 'sail artisan migrate:rollback --pretend', 'allow'],
      ['sail-help', 'sail artisan migrate:rollback --help', 'allow'],
      ['php-force', 'php artisan migrate:rollback --step=1 --force', 'ask'],
      ['php-pretend-force', 'php artisan migrate:rollback --pretend --force', 'ask'],
      ['php-env-eq', 'php artisan migrate:rollback --env=staging', 'ask'],
      ['php-env-sep', 'php artisan migrate:rollback --env staging', 'ask'],
      ['php-env-prod', 'php artisan migrate:rollback --env=production', 'ask'],
      ['php-pretend-env', 'php artisan migrate:rollback --pretend --env=production', 'ask'],
      ['php-outside-attached', 'php artisan migrate:rollback --pretend --path=/outside/migrations', 'ask'],
      ['php-outside-separate', 'php artisan migrate:rollback --pretend --path /outside/migrations', 'ask'],
      ['artisan-force', './artisan migrate:rollback --force', 'ask'],
      ['sail-force', 'sail artisan migrate:rollback --force', 'ask'],
      ['fresh-stays-denied', 'php artisan migrate:fresh', 'deny'],
      ['refresh-stays-denied', 'php artisan migrate:refresh', 'deny'],
      ['reset-stays-denied', 'php artisan migrate:reset', 'deny'],
      ['wipe-stays-denied', 'php artisan db:wipe', 'deny'],
    ]),
    ['php-env-force-shell', shell('DB_CONNECTION=sqlite DB_URL= DB_DATABASE=rollback.sqlite php artisan migrate:rollback --step=1 --force'), 'ask'],
  ],
});
