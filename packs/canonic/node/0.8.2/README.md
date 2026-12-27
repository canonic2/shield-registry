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

Everything else follows [0.8.1](../0.8.1/README.md).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-commitlint-folder.test.mjs`.
