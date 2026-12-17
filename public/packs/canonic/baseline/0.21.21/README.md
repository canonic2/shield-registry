# Baseline permissions 0.21.21

`stat` accepts every option in every profile, including BSD `-t` time
formats and GNU options Baseline didn't list, because no `stat` option
writes, runs a program or reads anything beyond file metadata. For example:

```sh
stat -f '%N | modified=%Sm | bytes=%z' -t '%Y-%m-%dT%H:%M:%S%z' package.json
stat --terse --file-system .
```

Forms Baseline doesn't parse of programs that only print, wait or hash, such
as `date`, `seq`, `uname` and `sleep`, no longer ask.
They run like any program no pack covers: allowed outside Strict. Their known
risky forms keep their own rules, so setting the clock still asks:

```sh
date -r 1797469278
uname -o
```

Like `cat`, `head`, `tail`, `wc`, `cut` and `sort` already did,
`diff`, `cmp`, `comm`, `paste`, `column`, `nl`, `tee`, `tr`, `df`,
`du`, `file` and `tree` take options Baseline doesn't list, with every
operand's path still checked. Only options known to write, run a program or
read an unchecked file list are reviewed: `diff --to-file`, `file -C`,
`tree -o`/`-R` and `du --files0-from`:

```sh
diff --unified=3 --color=never a.txt b.txt
tree -J --prune .
```

Other behavior follows [0.21.20](../0.21.20/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-stat-options.test.mjs`.
