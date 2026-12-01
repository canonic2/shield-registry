# Baseline permissions 0.21.4

All profiles allow creating a tar archive of approved files and folders, for
example `tar -czf /tmp/acme-overlay.tar.gz src/main.rs` or
`tar --format=ustar --no-mac-metadata -czf acme.tar.gz src`. Shield checks
every member operand and each folder's existing contents against the approved
readable paths, so archiving a folder that contains `.ssh` or another
protected entry is refused. The `-f` archive must be in an approved writable
location; native Claude Code and Codex hooks include the system temporary
folders in those locations. All profiles also allow listing an approved archive with
`tar -tzf acme.tar.gz`. Format, compression and output options such as
`--format`, `-z`, `-j`, `-J` and `-v` need no review. The rules cover
`tar`, `gtar` and `bsdtar`.

Extraction with `-x` or `--extract` asks in every profile, because it
writes the archive's members into the working folder or the `-C` folder and
can replace existing files.

These forms are refused with a rewrite: an archive name containing `:`, which
GNU tar reads as a remote `host:path` archive; `-` for standard output; no
`-f` archive; `-C`, `-T` and `-X`, which read files the operands do
not name; `-P`, `-h`, `-L` and `-H`, which
leave the checked paths; and `--remove-files`, `-g`, `--index-file` and
multi-volume options, which write or delete other files. Options that run
another program, such as `-I`, `--to-command`, `--checkpoint-action` and
`--rsh-command`, are refused in every mode. Old-style mode words without a
dash, such as `tar czf`, are refused; write `tar -czf`.

All profiles allow digest tools on approved files or standard input:
`sha1sum`, `sha224sum`, `sha256sum`, `sha384sum`, `sha512sum`,
`md5sum`, `b2sum`, `cksum` and BSD `md5`, for example
`sha256sum src/main.rs`. Output and algorithm options need no review. Shield
checks each named file against the approved readable paths. `-c` and
`--check` read the files listed inside a checksum file, so they are refused.
`shasum` keeps its 0.21.3 rule.

All profiles allow `ls -T` for full timestamps and `ls -D FORMAT` for a
custom timestamp format, for example `ls -l -D %Y-%m-%dT%H:%M src`. GNU
`ls -D` takes no value, so when the word after `-D` names an existing file
or folder, that word would be listed rather than used as a format; that form
is refused. Write the format as its own word, as in `ls -lD %Y src`; GNU reads
letters attached after `-D` as more options, so `ls -lD%Y` is refused too.

With Shield 0.66.0, an option after a `grep` pattern takes its value from the
next word when neither names an existing path, so
`grep -r Acme docs --include '*.md'` is allowed. A late value that names an
existing file, which `POSIXLY_CORRECT` grep would search, is still refused.

This release requires Shield 0.66.0 or later.

Other rules and requirements match [Baseline 0.21.3](../0.21.3/README.md).

Generate with `node scripts/build-baseline-effects.mjs`. Validate with
`npm test -- --shield /absolute/path/to/shield scripts/baseline-effects.test.mjs`.

Licensed under MIT.
