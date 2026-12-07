# Git permissions 0.13.4

Requires Shield `>=0.66.1, <1.0.0`.

Loose and Recommended allow deleting a stale remote-tracking ref with a
precondition, the cleanup `git fetch --prune` performs after a merged pull
request's branch is deleted:

```sh
git update-ref --no-deref -d refs/remotes/origin/feature-x 4f3c2b1a9e8d7c6b5a4f3c2b1a9e8d7c6b5a4f3c
```

Git refuses if the ref no longer points to the full object ID given, and
`--no-deref` deletes the ref itself even if it is a symbolic ref pointing
elsewhere. `-d` and `--no-deref` may come in either order. Strict asks.

Any other ref deletion keeps its review, and Strict refuses it: a local branch
or tag, a remote-tracking ref without `--no-deref` or a full old object ID, or
extra options. Its reason now says what is at stake, commits that only the ref
kept reachable, instead of "May discard uncommitted work". `git replace`
deletions and reflog expiry get the same correction.

Other commands follow [0.13.3](../0.13.3/README.md).

Generate with `node scripts/build-git-allow-by-default.mjs 0.13.4`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/git-remote-ref-deletion.test.mjs`.
