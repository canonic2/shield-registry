# PHP, Composer and Laravel permissions 0.3.1

Composer can select an approved write folder with `--working-dir=DIR`,
`--working-dir DIR` or `-d DIR`. The folder can be another approved checkout.
Shield checks the rest of the command and its relative paths from that folder.

```sh
composer --working-dir=app update vendor/package --no-install --no-scripts --dry-run
composer -d app install
```

Missing values, repeated options and unresolved or unapproved paths ask.
Shield checks a folder that does not exist yet where it would be created.
The `package_additions` setting still covers `require` and `create-project`.
Global changes, credential access, self-updates and `composer exec` still
ask, including after global flags such as `--no-interaction`.

## Laravel migration rollbacks

`migrate:rollback` is no longer denied unconditionally, through `php artisan`,
`./artisan` or `sail artisan`:

- `help migrate:rollback`, `migrate:rollback --help` and `migrate:rollback --pretend`
  are always allowed;
- local `migrate:rollback` follows the `migration_rollbacks` setting (`allow` by
  default, or `ask` to review each rollback);
- `--force`, `--env` (attached or separate) and production environments ask with
  either value;
- `migrate:fresh`, `migrate:refresh`, `migrate:reset` and `db:wipe` stay denied.

Other decisions follow [0.3.0](../0.3.0/README.md).

Regenerate with `npm run build:pack -- php`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php/php-working-directory.test.mjs`.
