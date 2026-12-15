# Baseline permissions 0.21.20

## Listing through links

`find -L`, `find -H` and `find ... -follow` list files the same way as a
plain `find`, without asking. Following a link prints more names but reads no
file contents, so these walks no longer count as find actions. For example,
this lists the keep-rule files that packages ship, including packages that a
package manager links into place:

```sh
find node_modules -maxdepth 4 -name '*.pro' -follow
```

Each start folder is still checked against the approved read folders and
credential exclusions. `-exec`, `-execdir`, `-ok`, `-okdir`, `-delete`,
`-fls` and `-fprint` still ask, and reference-file tests such as `-newer`
keep their decision.

Requires Shield `>=0.86.0, <1.0.0`.
Other behavior follows [0.21.19](../0.21.19/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-follow-links.test.mjs`.
