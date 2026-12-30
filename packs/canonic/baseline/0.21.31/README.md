# Baseline permissions 0.21.31

## Filtering text with awk

Use comparisons in patterns and parentheses, alternatives in a regular
expression, a literal pipe in a string or logical OR on standard input and
files in approved folders.

```sh
awk 'length > 82' README.md
awk '/(red|green)/ {print $2}' README.md
awk '/name@example.com/ {print $2}' README.md
awk 'NR==1{getline;print}' README.md
awk '{if ($1 > 10 || $2 > 20) print}' README.md
```

Redirecting output, piping to a command, loading code, reading the environment
and changing the input list still ask. So do ambiguous forms. The extra check
recognizes regular expressions (including a literal `@`) at the start of a
pattern or after `~`, and comparisons before the first action or inside up to
two levels of parentheses. `@include`, `@load` and indirect `@fn()` calls still
ask.

A bare `getline` advances the current input. A line-number test or a regular
expression can select the record. The action can print the next record or a
field. Reading another file or command with `getline` still asks.

## Substituting text with sed

On standard input, a single substitution such as `sed -E 's/[,/]/_/g'` can
use a slash inside a simple bracket expression. For more complex expressions
or file operands, change the delimiter to avoid differences between sed
implementations, as in `sed -E 's|[,/]|_|g'`.

In an `s` replacement a backslash can escape a literal line break. This
works with standard input and checked file operands, including macOS
in-place edits with `-i ''`. The multiline form cannot execute a command or
open another file from the script.

## Reading JSON with jq

Shield checks the contents of `-f FILE` and `--from-file FILE` like an inline
filter on Shield 0.92.0 and later. Earlier versions still ask for program
files. The program and every input must be in approved read folders.

```sh
jq -c '.cases[] | .env' data.json
jq -c '.cases[] | select(.name | test("^env-"))' data.json
jq -r -f filter.jq data.json
```

Fields and string tests can use the word `env`. Calling `env`, reading `$ENV`,
loading modules with `import` or `include` and adding a module path with `-L`
still ask.

## Checking exact process names

Use `pgrep -lx "cargo|rustc|cargo-nextest"` to list matching names and IDs,
or `pgrep -xq "cargo|cargo-nextest|rustc"` to check for a match quietly.
Listing full arguments with `pgrep -fl` stays blocked.

## Listing files and keeping sed backups

Use `ls -la --time-style=long-iso docs`, `ls --zero docs` or `ls --color=auto`
with a Shield build that recognizes GNU listing options. Shield checks every
listed path, including the current directory when no path is given. An unknown
option asks. Recursive listings that follow links remain blocked.

`sed -i.bak 's/one/two/' README.md` and
`sed --in-place=.bak -e 's/one/two/' README.md` check both `README.md` and
`README.md.bak` as writes. Both must be in approved write folders. Wildcard
and directory suffixes and backups with block scripts still ask.

## macOS signing metadata

The `signing_metadata` setting defaults to `allow` for two exact queries,
using `security` or `/usr/bin/security`.

```sh
security find-identity -v -p codesigning
security find-certificate -a -c "Apple Development" -p
```

Choose `ask` to review these lookups of developer names, team identifiers
and public certificates. Other selectors, named keychains and extra options
stay outside this rule. Password reads, dumps and exports stay blocked.
Shield checks each later command in a pipeline separately.

The separate `provisioning_profiles` setting defaults to `allow` for
`security cms -D -i target/App.app/embedded.mobileprovision` with the same
two executable names. The resolved file must exist in a readable app bundle.
The output goes to standard output. Choose `ask` to review the team and
device identifiers the profile may list.

Shield checks other stages independently. It can verify the input file
beside `awk '{print $1}'`. A pipeline with `awk 'NR==1{getline;print}'`
still asks because Shield cannot confirm that the filter leaves files
unchanged while the decoder reads the profile.

## Reading tool output

If a tool stores a result outside the approved folders, look for an option
to save it in the project. The file-read refusal gives Workbench as an example.
Use `workbench page screenshot` with `--save` and read the path in `saved`.

## Passing many variables with env

`env NAME=VALUE ... COMMAND` now works with any number of assignments, not
just up to eight. Shield still decides the launched command and checks
variables that choose code, such as `PATH` or `HOME`. Running `env` with
assignments and no command still asks because it prints the environment.

## Searching with grep -C NUM

`grep -C NUM PATTERN` and `grep --context NUM PATTERN` now work with a
separate count, both on piped input and on files in approved read folders,
alongside `-CNUM` and `--context=NUM`. File operands and `-f` pattern files
are checked against the approved read folders, and protected files, `-R`,
unlisted options and a bare `-C` or `--context` without a number stay denied.

## Changing directory into read-only folders

`cd` stays limited to approved writable folders because later commands in the
same shell run from the resulting directory. When `cd` asks for a read-only
folder, the prompt now suggests staying in the project and passing absolute
paths directly to read commands such as `rg` or `cat`.

Other decisions follow [0.21.30](../0.21.30/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-text-filters.test.mjs`.
