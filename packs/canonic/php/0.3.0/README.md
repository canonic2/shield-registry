# PHP, Composer and Laravel permissions 0.3.0

Requires Shield `>=0.87.0, <1.0.0`.

Three settings decide whether common actions ask. Each is `allow` by default;
choose `ask` to review every request, as 0.2.0 did.

| Setting | Covers | Asks with either value |
| --- | --- | --- |
| `package_additions` | `composer require` and `create-project` | `composer global`, `composer exec`, another working folder |
| `tinker_sessions` | `artisan tinker`, through PHP, Artisan or Sail | `--env`, `--force` or a `production` argument |
| `public_sharing` | `sail share` | None |

`package_additions` has the same name in the Go, Node and Python packs.
Composer plugins and scripts run when a package is installed. Destructive
Artisan commands such as `migrate:fresh` stay refused.

Everything else carries forward from [0.2.0](../0.2.0/README.md).

Regenerate with `npm run build:pack -- php`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/php/php-action-settings.test.mjs`.
