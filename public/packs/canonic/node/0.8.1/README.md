# Node permissions 0.8.1

## Project tests

`project_node_tests` defaults to `enabled`. Shield allows `node --test` in
the project, including automatic discovery and existing project test files.
Tests can load other code and start child processes. Startup overrides such as
`--import` and `NODE_OPTIONS` still ask, as do test files outside the project.

Choose `ask` to review these runs, even with a Codex test prefix enabled.
The host access settings keep their existing defaults.

## Dependency audits

Dependency audits with Yarn and pnpm no longer ask, like `npm audit`:

```sh
yarn npm audit --all --recursive --environment production --severity moderate
yarn audit --level moderate
pnpm audit --prod --audit-level high
```

They read the lockfile and ask the configured registry about known
vulnerabilities. The same commands are allowed through Corepack and in an
approved folder, with `yarn --cwd FOLDER` or `pnpm --dir FOLDER`.

These still ask:

- `pnpm audit` with `--fix`, `--interactive`, `--ignore` or
  `--ignore-unfixable`, and `npm audit fix`, which change project files;
- another `--registry`, which would receive the list of dependencies;
- a folder outside the approved ones.

Everything else follows [0.8.0](../0.8.0/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-audits.test.mjs`.
