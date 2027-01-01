# PHP, Composer and Laravel permissions 0.3.2

## Inline PHP code (`inline_code`)

Adds the `inline_code` setting (`allow` by default; choose `ask` to review),
shared with the Python and Node packs:

- With `allow`, directly supplied literal inline PHP (`php -r`, `php --run`,
  `-B`/`--process-begin`, `-R`/`--process-code`, `-E`/`--process-end`, with
  optional `-n`/`-q`/`-H`) runs from an approved write folder without asking.
- Independent of `tinker_sessions`.
- With either value, `-F`/`--process-file`, startup and extension overrides
  (`-c`, `-z`, `auto_prepend_file`, `PHPRC`, `PHP_INI_SCAN_DIR`), opaque shell
  substitutions (`php -r "$(...)"`), piped downloads (`curl ... | php`),
  standard input (`php`, `php -`), and running outside approved write folders
  continue to ask or be refused.

Other decisions follow [0.3.1](../0.3.1/README.md).

Regenerate with `npm run build:pack -- php`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php/php-inline-code.test.mjs`.
