# Node permissions 0.8.2

Commitlint no longer asks when the package manager selects its folder:

```sh
echo "fix(acme): Example subject" | yarn --cwd packages/api commitlint
yarn --cwd packages/api commitlint --from HEAD~3 --to HEAD
pnpm --dir packages/api commitlint --last
```

The folder must be in the project or another approved write folder, as for
`yarn --cwd FOLDER run NAME`. These still ask:

- a folder outside the approved ones, or a protected one such as `.git`,
  `.shield` or `.claude`;
- `--config` and `--edit` with a relative path, which Commitlint reads from the
  named folder, or with a path outside the approved folders;
- options that load a module or change what Git runs, such as `--extends`,
  `--format` and `--git-log-args`, and Commitlint's own `--cwd` as well.

## Formatting standard input with Oxfmt

`oxfmt --stdin-filepath FILE` no longer asks. It prints the formatted text and
changes no file, so an agent can preview a change:

```sh
yarn oxfmt --stdin-filepath src/app.ts < src/app.ts | diff src/app.ts -
```

The path must be in the project and outside protected folders. With any other
option, such as `--write` or `--config`, or with a file to format, it still
asks. Writing the output to a file is decided as a file write.

## Quoted patterns with ESLint

A quoted pattern no longer asks when it starts with a folder in the project:

```sh
yarn eslint "src/modules/{alpha,beta}/**/*.ts"
```

These still ask: a pattern with no plain folder first, such as `**/*.ts` or
`{src,tests}/**`, one that starts in a protected folder or outside the project,
one with `..` anywhere, and a negated one.

## Knip's reporters

`knip --reporter NAME` no longer asks for the reporters Knip includes:
`symbols`, `compact`, `codeowners`, `cycles`, `json`, `codeclimate`,
`markdown`, `disclosure`, `github-actions` and `sarif`. Knip loads any other
name from a file or package, so it still asks, as `--reporter-options` does.

Everything else follows [0.8.1](../0.8.1/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-folder.test.mjs`.
