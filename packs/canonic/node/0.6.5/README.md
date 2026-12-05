# Node permissions 0.6.5

Loose and Recommended allow `commitlint --edit /absolute/path/to/message`
and `commitlint -e /absolute/path/to/message` from an approved project,
including bare Yarn and pnpm shorthand, when the message resolves to a regular
file within approved read scope. Strict asks. Bare `--edit`, which reads Git
metadata, and relative paths, which commitlint resolves from the Git root,
still ask. Protected paths and requests with unmodeled options still ask.

Other decisions follow [0.6.4](../0.6.4/README.md).

Generate with `node scripts/build-node-commitlint-edit.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/node-commitlint-edit.test.mjs`.
