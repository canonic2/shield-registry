# PHP, Composer and Laravel permissions 0.1.4

Requires Shield `>=0.85.0, <1.0.0`, as [0.1.3](../0.1.3/README.md).

## Allowed by default

Loose and Recommended allow PHP, Composer, the test and quality tools, Artisan,
the Laravel installer and Sail unless a rule below asks. Strict asks. For
example:

```sh
composer show --locked --format=json | jq -r '.locked[].name'
composer update --with-all-dependencies symfony/http-kernel guzzlehttp/guzzle
composer audit --locked --format=summary
vendor/bin/phpunit --filter testExample
vendor/bin/phpstan analyse --memory-limit=1G src
php artisan migrate
php -d memory_limit=-1 script.php
```

These run project code: Composer plugins and scripts, tests and their bootstrap,
quality tool configuration and the Laravel application. Use Strict for a project
whose code you don't trust.

## Asks

Loose and Recommended ask, and Strict denies, for:

- `composer global`, `self-update`, `exec`, `require` and `create-project`;
- `composer config` with `--global`, `--auth` or a credential key such as
  `github-oauth.github.com`, and `--working-dir` or `-d`;
- PHP code on the command line (`php -r`, `-B`, `-R`, `-F`, `-E`), from standard
  input (`php`, `php -`) or in an interactive session (`php -a`);
- `-c`, `-z` and `-d` settings that load code, such as `auto_prepend_file` and
  `extension`;
- `php -S` bound to an address other than loopback;
- Laravel work with `--force`, `--env` or a `production` argument, and `tinker`;
- `sail share`;
- a file outside the approved folders, or a protected one such as `.env`, named
  by any tool but Sail. Words are checked as paths, so absolute paths inside
  the project run. An attached option value such as `--config=/x` asks when it
  is absolute or starts with `~` or `..`; write `--config x` instead.

An inline `PHPRC`, `PHP_INI_SCAN_DIR`, `COMPOSER`, `COMPOSER_VENDOR_DIR` or
`COMPOSER_BIN_DIR` assignment asks. A value already in the environment isn't
checked. A PHPUnit path that resolves outside `vendor/` asks, and destructive
Artisan commands such as `migrate:fresh` keep their decision, as in 0.1.3.

Retained fixtures for commands that now run, such as bare `composer show` and
`php artisan test`, expect the new decision.

Sources: [PHP command line options](https://www.php.net/manual/en/features.commandline.options.php),
[Composer command-line interface](https://getcomposer.org/doc/03-cli.md) and
[Artisan](https://laravel.com/docs/artisan).

Generate with `npm run build:pack -- php`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/php-risk-review.test.mjs`.
