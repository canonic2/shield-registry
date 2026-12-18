# Baseline permissions 0.21.24

An inline awk program reading files in approved folders, or standard input, is
allowed when it only filters text:

```sh
awk '/acme/{print "x"; next} {print}' README.md
awk -v f=acme -F: '$1 == f {print $2}' config.txt
awk 'NR >= 3 {sub(/acme/, "corp"); print}' README.md
sort notes.txt | awk '!seen[$0]++'
```

Earlier versions allowed only `{print $N}`. A program still asks when it names
a form with other effects:

- `system`, and `|` to or from a command
- `getline`, which can read files that aren't operands
- `>` and `>>`, which write files
- `@` directives and indirect calls
- `ARGV`, which can add input files, and `ENVIRON`, which can print secrets

The check reads the program as text, so a comparison with `>`, such as
`$3 > 100`, or a regex containing `|` also asks; `>=` is allowed. Program
files and extensions (`-f`, `-i`, `-l`) and options other than `-F` and
`-v` still ask. So do these programs with file operands outside approved
folders or in protected folders such as `.ssh`; `{print $N}` there is
still denied.

Other behavior follows [0.21.23](../0.21.23/README.md), including the retained
`protection_set` confirmation for older Shield clients.

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-awk-programs.test.mjs`.
