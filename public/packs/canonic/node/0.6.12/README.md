# Node permissions 0.6.12

Safety change: a project script that loads code or configuration from outside the
project asks in every profile. A script passes its arguments to its tool, and
many tools run their configuration as code, so this form ran unreviewed under
Loose and Recommended:

```sh
yarn lint --config /tmp/elsewhere/lint.config.js
```

The check covers `--config`, `-c`, `--config-path`, `--config-file`, `--configFile`, `--config-dir`, `--rcfile`, `--tsconfig`, `--require`, `-r`, `--import`, `--loader`, `--experimental-loader`, `--preload`, `--plugin`, `--plugin-search-dir`, `--resolve-plugins-relative-to`, `--rulesdir`, `--resolver`, `--globalSetup`, `--globalTeardown`, `--setupFiles`, `--setupFilesAfterEnv`, `--env-file`, `--preset`, `--project`, `--projects`, `--env`, `--environment`, `--testEnvironment`, `--testRunner`, `--runner`, `--transform`, `--format`, `--formatter`, `--custom-formatter`, `--reporter`, `--reporters`, `--parser`, `--plugins`,
written after the script name or after `--`, for npm, pnpm, Yarn and their
Corepack, workspace, filter and folder forms. Files inside the project keep the
script's decision, and other options are not restricted.

Commands that gain a decision of their own:

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| Scripts in a package folder: `pnpm --dir DIR run lint`, `pnpm -C DIR test`, `yarn --cwd DIR lint`, `npm --prefix DIR run lint --fix` | Allow | Allow | Ask |
| Plain installs in a package folder, such as `pnpm --dir DIR install` | Allow | Allow | Ask |
| Listings in a package folder, such as `pnpm --dir DIR list` | Allow | Allow | Allow |
| `yarn install --mode=update-lockfile` and `--mode=skip-build` | Allow | Allow | Ask |
| `yarn workspaces foreach -A run SCRIPT` | Allow | Allow | Ask |
| `yarn npm info PACKAGE` | Allow | Allow | Allow |

The package folder can be relative or absolute and has to resolve inside an
approved writable folder, outside agent settings; another folder asks. Package
execution asks with or without a folder, as `pnpm exec jest` does. Tools with
their own argument checks, such as `eslint` and `vitest`, ask when run through a
folder option; run them from the folder.

`yarn workspaces foreach` asks for `exec`, `add`, `npm publish` and other
manager commands, for options this pack doesn't list, and for any option that
names a configuration or code file.

Other decisions follow [0.6.11](../0.6.11/README.md).

Requires Shield 0.78.0 or later. A trusted project Node test command can appear
in a literal `&&` chain when every command passes its own checks. The retained
shell-chain fixture uses that reviewed current-engine expectation; published
fixtures in previous versions remain unchanged.

Generate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-script-paths.test.mjs`.
