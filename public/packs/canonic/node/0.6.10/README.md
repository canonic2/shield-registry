# Node permissions 0.6.10

Loose and Recommended allow Commitlint with `--cwd DIR` or `-d DIR` when DIR is
a literal folder inside the project, outside protected paths such as `.git`
and `.shield`. This applies directly and through Yarn or pnpm. Strict asks.

```sh
yarn commitlint --cwd packages/example --config /path/to/project/commitlint.config.mjs --print-config
yarn commitlint --cwd packages/example --from HEAD~3 --to HEAD
yarn commitlint -d packages/example --edit /path/to/scratch/commit-msg.txt
```

`--config` and `--edit` must be absolute paths, checked as before: the
configuration within approved read scope, and the message a regular file there.
Commitlint resolves relative values against DIR, while Shield checks paths from
the folder the command starts in. So a relative configuration such as
`--config ../../commitlint.config.mjs` still asks. Other accepted options are
`--from`, `--to`, `--last` and display flags. Outside or protected folders,
repeated folders, operands and other options still ask.

Other decisions follow [0.6.9](../0.6.9/README.md).

Generate with `node scripts/build-node-commitlint-cwd.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-commitlint-cwd.test.mjs`.
