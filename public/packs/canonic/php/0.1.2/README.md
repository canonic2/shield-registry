# PHP, Composer and Laravel permissions 0.1.2

Requires Shield `>=0.73.0, <1.0.0`.

## Focused PHPUnit runs

Loose and Recommended allow the project's Composer PHPUnit to run named test
files. Strict denies it.

```sh
vendor/bin/phpunit --no-coverage tests/ExampleTest.php
./vendor/bin/phpunit --filter testExample tests/ExampleTest.php
```

Run it from a folder inside the project. Each operand must be an existing
`.php` file inside the project and outside protected paths such as `.env` and
`.git`. `PHPRC` and `PHP_INI_SCAN_DIR` must be unset or empty. Options that
select tests, order them, stop early or change console output are allowed.

The test files, the project's PHPUnit configuration and the bootstrap code it
names run with your permissions. Use Strict for a project whose code you don't
trust.

Composer's `vendor/bin/phpunit` is a script or a link inside `vendor/`, and both
forms run. If the path resolves to a program in an approved folder but outside
any `vendor/` folder, the run asks. Shield doesn't check who installed the
runner, and it doesn't detect a link to a program outside every approved folder.

Runs without a test file, folders, `phpunit` from `PATH`, and options that load
code or write files still ask, such as `--bootstrap`, `--configuration`,
`--extension`, `-d`, `--coverage-html` and `--log-junit`.

## Laravel tests

`php artisan test` and `./artisan test` ask in Loose and Recommended, with or
without a filter, alongside Baseline. Strict denies them. Commands that delete
data, such as `php artisan migrate:fresh`, keep their decision.

Other decisions follow [0.1.1](../0.1.1/README.md).

Generate with `npm run build:pack -- php`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/php-focused-tests.test.mjs`.
