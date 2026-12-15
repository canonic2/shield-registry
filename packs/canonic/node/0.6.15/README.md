# Node permissions 0.6.15

Requires Shield 0.85.0 or later, as [0.6.14](../0.6.14/README.md).

Corepack runs a pinned package manager when its name carries a version, a
dist-tag or an integrity suffix. These requests now decide exactly like the
same request without the version, in every profile:

```sh
corepack pnpm@11.9.0 list --depth -1
corepack pnpm@latest run build
corepack yarn@4.5.0 why react
corepack npm@10.9.0 ls
```

This covers every Corepack rule: inspection, scripts, installs, folder and
workspace forms, credential and global-operation boundaries, and the
unlisted-command review, so an unfamiliar versioned command asks instead of
falling through to Baseline's refusal. A version written as a URL or a path is
not a version and keeps its review.

`corepack pnpm list`, `why`, `outdated` and `info` now accept the same
options as direct `pnpm list`, such as `--depth -1`, and the same
`ll`, `la`, `explain`, `root` and `bin` commands. Other decisions
follow 0.6.14.

Source: [Corepack](https://github.com/nodejs/corepack#corepack-binary-nameversion--args).

Regenerate with `npm run build:pack -- node`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/node/node-corepack-versions.test.mjs`.
