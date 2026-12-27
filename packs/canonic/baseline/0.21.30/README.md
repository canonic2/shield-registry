# Baseline permissions 0.21.30

## Deleting with find

`find` with `-delete` is decided by the folders it starts from, like
`rm -r`. These no longer ask in the project or another approved folder, such as
the agent's temporary folder:

```sh
find build -mindepth 1 -delete
find build docs -name '*.tmp' -type f -mtime +7 -delete
```

These still ask:

- a folder outside the approved ones, or one that is or holds `.git` or Shield's
  own files. The project's root does, so name a folder below it;
- no folder before the first test, or one named with `-f` or `-files0-from`;
- `-L`, `-H` and `-follow`, which delete through links;
- an action that runs a command or writes a file, such as `-exec` or
  `-fprint`, and any test the pack doesn't list.

The prompt now explains the deletion. It used to suggest reading the files.

## File lists Shield can't read

Shield can't know which files the substitution in
`wc -l $(find docs -type f)` names. It used to ask the user with general advice.
Now the agent gets the request back with the command and the part Shield couldn't
resolve quoted, and is told to run the inner command first. The user isn't
prompted. This applies to `cat`, `head`, `tail` and `wc`, and to variables and
wildcards Shield can't resolve.

A search such as `find $FOLDER -type f`, which was denied, is explained the same
way. Policy previews show Ask for these requests.

The advice about rotating logs is only shown for `tail -F`, `--retry` and
`--follow`. `wc --files0-from` has its own.

Everything else follows [0.21.29](../0.21.29/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-deletions.test.mjs`.
