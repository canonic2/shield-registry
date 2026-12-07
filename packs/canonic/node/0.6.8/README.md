# Node permissions 0.6.8

Loose and Recommended allow `yarn node --version` and `yarn node -v` (also
through `yarnpkg`) from inside the project, the same as the
`yarn --cwd DIR node --version` form from [0.5.1](../0.5.1/README.md). It
prints the version of the Node runtime Yarn launches, which can differ from the
`node` the shell finds. Strict asks because Yarn can load project
configuration, plugins and a `yarnPath` release. Any other Node argument,
inline code, a preload or a project that selects another package manager keeps
its existing decision.

Other decisions follow [0.6.7](../0.6.7/README.md).

Generate with `node scripts/build-node-yarn-node-version.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-yarn-node-version.test.mjs`.
