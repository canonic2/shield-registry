# Git permissions 0.13.3

Requires Shield `>=0.66.1, <1.0.0`.

From a Gate project root, Loose and Recommended publish a Codex prefix for

```sh
git --git-dir=.gate/repos/public/.git --work-tree=. stash apply
```

so restoring a stash during rebase recovery runs without a second Codex prompt
for writing the repository. Shield still checks the full command: the working
directory must be the project root, both selectors must resolve inside the
project, and the command may add only `--index`, `--quiet` or `-q` and at
most one stash reference (`stash@{N}` or an object ID). Anything else under the
prefix, or a Git directory that is a Git file, asks in every profile; Codex
then refuses it rather than run it outside its sandbox. Strict asks and
exports no prefix.

Another Git directory or work tree, `stash pop`, `drop` and other stash
commands keep their existing decisions and get no prefix.

Other commands follow [0.13.2](../0.13.2/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.3`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-gate-stash.test.mjs`.
