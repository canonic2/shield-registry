// Independent expected decisions for the PHP 0.3.0 settings.
import {settingCases} from '../shared/action-settings.mjs';

const run = command => ({argv: command.split(' ')});

/** Retained cases that asked in 0.2.0 and are allowed by default. */
export const nowAllowed = [
  'request-39-recommended', 'composer-6-recommended', 'composer-28-recommended', 'artisan-5-recommended',
  'risk-review-composer-require-recommended', 'risk-review-composer-create-project-recommended',
  'risk-review-artisan-tinker-recommended', 'risk-review-sail-share-recommended',
];

const follows = [
  ['require', run('composer require monolog/monolog'), 'package_additions'],
  ['require-dev', run('composer require --dev phpunit/phpunit:^12'), 'package_additions'],
  ['create-project', run('composer create-project laravel/laravel example'), 'package_additions'],
  ['tinker', run('php artisan tinker'), 'tinker_sessions'],
  ['tinker-execute', {argv: ['php', 'artisan', 'tinker', '--execute=echo 1;']}, 'tinker_sessions'],
  ['artisan-tinker', run('./artisan tinker'), 'tinker_sessions'],
  ['sail-tinker', run('sail artisan tinker'), 'tinker_sessions'],
  ['sail-share', run('sail share'), 'public_sharing'],
];

const always = [
  ['install', run('composer install'), 'allow'],
  ['update', run('composer update'), 'allow'],
  ['global-require', run('composer global require laravel/installer'), 'ask'],
  ['exec', run('composer exec -- phpunit'), 'ask'],
  ['require-elsewhere', run('composer require --working-dir=/outside monolog/monolog'), 'ask'],
  ['create-project-outside', run('composer create-project laravel/laravel /outside/example'), 'ask'],
  ['tinker-production', run('php artisan tinker --env=production'), 'ask'],
  ['sail-tinker-production', run('sail artisan tinker --env=production'), 'ask'],
  ['inline-code', {argv: ['php', '-r', 'echo 1;']}, 'ask'],
  ['public-server', run('php -S 0.0.0.0:8000'), 'ask'],
  ['migrate-fresh', run('php artisan migrate:fresh'), 'deny'],
];

export const actionSettingCases = settingCases('settings', ['package_additions', 'tinker_sessions', 'public_sharing'], {follows, always});
