// Independent expected decisions for PHP 0.1.4, in the order loose,
// recommended, strict.
const open = ['allow', 'allow', 'ask'];
const review = ['ask', 'ask', 'deny'];
const destructive = ['ask', 'deny', 'deny'];
const deny = ['deny', 'deny', 'deny'];
const uncovered = ['ask', 'ask', 'ask'];

const rows = [
  // Routine work runs.
  ['show-locked', 'composer show --locked --format=json', open],
  ['audit', 'composer audit --locked --format=summary', open],
  ['outdated', 'composer outdated --direct --strict', open],
  ['why-not', 'composer why-not php 8.5 --recursive', open],
  ['install', 'composer install --no-interaction --prefer-dist', open],
  ['update', 'composer update', open],
  ['update-packages', 'composer update --with-all-dependencies --no-interaction symfony/psr-http-message-bridge '
    + 'symfony/http-foundation guzzlehttp/guzzle vlucas/phpdotenv', open],
  ['update-wildcard', "composer u -W --minimal-changes 'symfony/*'", open],
  ['leading-option', 'composer --no-interaction update', open],
  ['remove', 'composer remove monolog/monolog', open],
  ['run-script', 'composer run-script test', open],
  ['dump-autoload', 'composer dump-autoload -o', open],
  ['config-local', 'composer config allow-plugins.pestphp/pest-plugin true', open],
  ['unfamiliar-command', 'composer future-command --future-option', open],
  ['vendor-composer', 'vendor/bin/composer show --direct', open],
  ['php-script', 'php scripts/check.php --verbose', open],
  ['php-memory', 'php -d memory_limit=-1 vendor/bin/phpstan analyse', open],
  ['php-info', 'php -i', open],
  ['php-version', 'php -v', open],
  // `-` names standard input, which the path check can't place in a folder.
  ['php-lint-stdin', 'php -l -', uncovered],
  ['php-server', 'php -S localhost:8000 -t public', open],
  ['php-server-ip', 'php -S 127.0.0.1:8080', open],
  ['phpunit', 'vendor/bin/phpunit --filter testExample', open],
  ['phpunit-coverage', './vendor/bin/phpunit --coverage-html build/coverage', open],
  ['pest', 'vendor/bin/pest --parallel', open],
  ['phpstan', 'vendor/bin/phpstan analyse --memory-limit=1G --level=8 src', open],
  ['psalm', 'vendor/bin/psalm --alter --issues=all', open],
  ['php-cs-fixer', 'vendor/bin/php-cs-fixer fix --config=.php-cs-fixer.dist.php', open],
  ['pint', './vendor/bin/pint --dirty', open],
  ['rector', 'vendor/bin/rector process src', open],
  ['phpcs', 'vendor/bin/phpcs --standard=phpcs.xml src', open],
  ['artisan-test', 'php artisan test --filter=ExampleTest', open],
  ['artisan-migrate', 'php artisan migrate', open],
  ['artisan-route', './artisan route:list --json', open],
  ['artisan-make', 'php artisan make:model Example -m', open],
  ['artisan-serve', 'php artisan serve', open],
  ['laravel-new', 'laravel new example', open],
  ['sail-up', 'sail up -d', open],
  ['sail-path', 'sail artisan test /var/www/html/tests/Feature', open],
  // Known risks ask.
  ['composer-global', 'composer global require laravel/installer', review],
  ['composer-self-update', 'composer self-update --2', review],
  ['composer-exec', 'composer exec -- rm -rf build', review],
  ['composer-require', 'composer require monolog/monolog', review],
  ['composer-create-project', 'composer create-project laravel/laravel example', review],
  ['composer-auth', 'composer config --auth github-oauth.github.com example', review],
  ['composer-token-key', 'composer config gitlab-token.gitlab.com example', review],
  ['composer-global-config', 'composer config -g repo.packagist composer https://example.com', review],
  ['composer-working-dir', 'composer update --working-dir=/outside', review],
  ['composer-working-dir-detached', 'composer show --working-dir other', review],
  ['composer-short-dir', 'composer -d other install', review],
  ['composer-clustered-dir', 'composer update -nWd/outside', review],
  ['composer-archive-outside', 'composer archive --dir=/outside', review],
  ['php-inline', `php -r 'echo PHP_VERSION;'`, review],
  ['php-inline-attached', `php -r'echo 1;'`, review],
  ['php-process', `php -R 'echo $argn;'`, review],
  ['php-stdin', 'php', review],
  ['php-stdin-dash', 'php -n -', review],
  ['php-interactive', 'php -a', review],
  ['php-prepend', 'php -d auto_prepend_file=other.php script.php', review],
  ['php-extension', 'php -dextension=other.so script.php', review],
  ['php-ini-file', 'php -c other.ini script.php', review],
  ['php-zend-extension', 'php -z other.so script.php', review],
  ['php-public-server', 'php -S 0.0.0.0:8000 -t public', review],
  ['php-lan-server', 'php --server=192.168.1.5:8000', review],
  // A word naming a file outside the approved folders, or a protected one,
  // fails the path check, which asks in every profile.
  ['php-outside-script', 'php /outside/check.php', uncovered],
  ['php-parent-script', 'php ../check.php', uncovered],
  ['phpunit-outside-report', 'vendor/bin/phpunit --log-junit /outside/report.xml', uncovered],
  ['laravel-outside', 'laravel new /outside/example', uncovered],
  ['phpcs-protected', 'vendor/bin/phpcs .env', uncovered],
  // An attached option value outside the project asks.
  ['phpunit-outside-bootstrap', 'vendor/bin/phpunit --bootstrap=/outside/bootstrap.php', review],
  ['phpstan-outside-config', 'vendor/bin/phpstan analyse -c/outside/phpstan.neon', review],
  ['phpstan-parent-config', 'vendor/bin/phpstan analyse --configuration=../phpstan.neon', review],
  ['artisan-force', 'php artisan migrate --force', review],
  ['artisan-env', 'php artisan migrate --env=staging', review],
  ['artisan-production', 'php artisan config:show --env production', review],
  ['artisan-direct-force', './artisan db:seed --force', review],
  ['artisan-tinker', 'php artisan tinker', review],
  ['sail-force', 'sail artisan migrate --force', review],
  ['sail-share', 'sail share', review],
  ['inline-php-ini', 'PHPRC=/outside/php.ini composer show', uncovered],
  ['inline-manifest', 'COMPOSER=other.json composer update', uncovered],
  // Existing decisions stay.
  ['artisan-fresh', 'php artisan migrate:fresh', destructive],
  ['sail-wipe', 'sail artisan db:wipe', destructive],
  ['lint-outside', 'php -n -l /outside/example.php', deny],
  ['lint-protected', 'php -n -l .env', deny],
  ['other-composer', '/outside/bin/composer show', uncovered],
];

export const casesFor = entries => ({schema_version: 1, cases: ['loose', 'recommended', 'strict'].flatMap((profile, index) =>
  entries.map(([name, source, decisions]) => ({name: `risk-review-${name}-${profile}`, profile, expected: decisions[index],
    input: {kind: 'shell', source, dialect: 'bash', dialect_version: null, original_input: {}}})))});
export const riskReviewCases = casesFor(rows);

// The reported pipelines, which also need Baseline for `jq` and `tail`.
export const pipelineCases = casesFor([
  ['show-pipeline', `composer show --locked --format=json 2>/dev/null | jq -r '.locked[] | "\\(.name) \\(.version)"'`, open],
  ['update-pipeline', 'composer update --with-all-dependencies --no-interaction symfony/mime guzzlehttp/guzzle 2>&1 '
    + "| grep -vE '^\\s*$' | tail -40", open],
  ['audit-pipeline', 'composer audit --locked --format=summary | tail -20', open],
  ['global-pipeline', 'composer global show | tail -20', review],
]);

// Retained requests whose review stays: each names a risk above. Every other
// retained request that asked in Loose and Recommended and was denied in Strict
// now runs in Loose and Recommended and asks in Strict.
export const stillReviewed = new Set([
  ['php', '-n', '-d', 'extension=/outside/extension.so', '-l', 'example.php'],
  ['php', '-n', '-c', '/outside/php.ini', '-l', 'example.php'],
  ['php', '-n', '-r', 'echo 1;', '-l', 'example.php'],
  ['php', '-r', 'echo 1;'], ['php', '-R', 'echo $argn;'], ['php', '-B', 'echo 1;', '-F', 'script.php'],
  ['php', '-S', '0.0.0.0:8000', '-t', '/outside'], ['php'],
  ['composer', '--working-dir=/outside', 'update'],
  ['composer', 'global', 'require', 'example/package'],
  ['composer', 'config', '--global', '--auth', 'github-oauth.github.com', 'example'],
  ['composer', 'exec', '--', 'php', '-r', 'echo 1;'],
  ['php', './artisan', 'tinker', '--execute=echo 1;'],
  ...['require', 'global', 'create-project', 'exec', 'self-update', 'selfupdate'].map(command => ['composer', command]),
  ['php', 'artisan', 'tinker'],
  ['phpstan', 'analyse', '--configuration=/outside/phpstan.neon'],
  ['phpcs', '--standard=/outside/ruleset.xml', 'src'],
].map(argv => JSON.stringify(argv)));
// Retained requests with a word the path check rejects, a file outside the
// project or `-` for standard input: it asks in every profile, so Strict asks
// instead of denying.
export const outsideWords = new Set([
  JSON.stringify(['php', '-n', '-l', '-']),
  JSON.stringify(['phpunit', '--bootstrap', '/outside/bootstrap.php', '--coverage-html', '/outside/report']),
  JSON.stringify(['phan', '--config-file', '/outside/config.php']),
  JSON.stringify(['phpmd', 'src', 'xml', '/outside/rules.xml']),
  'vendor/bin/phpunit /outside/ExampleTest.php',
]);

const request = row => row.argv ? JSON.stringify(row.argv) : row.input.source;

// The new decision for a retained row of a family that reviewed, or undefined.
export function changedDecision(row, family) {
  if (family.loose !== 'ask' || family.recommended !== 'ask' || family.strict !== 'deny') return undefined;
  if (stillReviewed.has(request(row))) return undefined;
  if (outsideWords.has(request(row))) return row.profile === 'strict' ? 'ask' : undefined;
  return {loose: 'allow', recommended: 'allow', strict: 'ask'}[row.profile];
}

// Rows of one file grouped by name without the profile suffix.
export function families(cases) {
  const result = new Map();
  for (const row of cases) {
    const name = row.name.replace(/-(loose|recommended|strict)$/, '');
    result.set(name, {...result.get(name), [row.profile]: row.expected});
  }
  return result;
}
