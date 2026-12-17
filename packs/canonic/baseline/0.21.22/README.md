# Baseline permissions 0.21.22

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Listing a tar archive in an approved folder is allowed, including in a
pipeline or after another command:

```sh
tar -tvzf build/acme.tar.gz | head -40
tar --list --file=build/acme.tar.gz | wc -l
ls -l build/acme.tar.gz && tar -tvzf build/acme.tar.gz
```

Earlier versions allowed the listing only on its own. They required proof that
the archive was an existing file, which Shield can't give while another command
in the same request may change files. Listing only reads the archive, so the path
check is enough: archives outside approved folders, in protected folders such as
`.ssh`, or linked from outside still ask. Extraction still asks, and options
that run a program are still denied.

`tar --version` is allowed, including for `gtar` and `bsdtar`. It only
prints the version.

Other behavior follows [0.21.21](../0.21.21/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-tar-listing.test.mjs`.
