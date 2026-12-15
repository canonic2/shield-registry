# Node permissions 0.6.14

Requires Shield 0.85.0 or later, as [0.6.13](../0.6.13/README.md).

Plain pnpm installs accept flag options and options written as `--name=value`
without a list of output options. For example:

```sh
corepack pnpm install --reporter=append-only
pnpm install --no-frozen-lockfile --lockfile-only
```

Loose and Recommended allow these installs; Strict asks. This includes `pn`,
`i`, existing filter/recursive forms and their Corepack routes. The operation
installs the project's declared dependencies and may run lifecycle scripts.

Package operands still use the dependency-addition rules. Unknown detached
option values cannot be distinguished from packages: use `--name=value`.
The checked leading folder form keeps its existing option grammar.
Destination, registry, configuration, code-loading and trust overrides retain
review. Code/configuration path preconditions and the chosen package manager
still apply. Other decisions follow 0.6.13.

Sources: [pnpm install](https://pnpm.io/cli/install) and
[pnpm CLI](https://pnpm.io/pnpm-cli).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-install-options.test.mjs`.
