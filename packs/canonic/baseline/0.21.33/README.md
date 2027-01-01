# Baseline permissions 0.21.33

Requires Shield `>=0.98.0, <1.0.0`.

## Shell scripts in approved write folders

`sh FILE`, `bash FILE` and `zsh FILE` (including `/bin/` and `/usr/bin/`
paths) are now allowed when run from an approved write folder and the first
operand is an existing regular file inside an approved write folder (such as
the project or a session temporary folder, excluding protected paths), using
`trust_execution: true`:

```sh
sh scripts/check.sh tests/unit
bash -eu scripts/check.sh
zsh -f scripts/check.sh
```

Plain execution flags (`-e`, `-u`, `-x`, `-v`, `-f`) are accepted for single
script files (`shell-trusted-working-script-flags`); plain launches without
leading shell flags accept trailing script arguments
(`shell-trusted-working-script`). `bash -n FILE` continues to be decided by
`shell-syntax-check`.

Inline execution (`-c`), standard input (`-s`, `-`, bare shell), interactive
or unlisted options (`-i`, `-o`, `--rcfile`, `+e`), startup environment
overrides (`BASH_ENV`, `ENV`, `ZDOTDIR`, enforced natively by Shield 0.98.0),
missing files, directories, protected files and scripts outside approved write
folders continue to ask.

## Inline Ruby, Perl and Bun code (`inline_code`)

Adds the shared `inline_code` setting (`allow` by default; choose `ask` to
review) with `trust_inline_code: true` (`trust-inline-code-v1`) for directly
supplied literal inline code from approved write folders:

- `ruby -e` (with harmless flags `-w`, `-v`, `-n`, `-p`, `-a`, `-l`, `-s`)
- `perl -e` / `-E` without file operands (with harmless flags `-w`, `-W`,
  `-n`, `-p`, `-a`, `-l`, `-s`, `-T`, preserving `edit-perl` and
  `review-perl-attached` for file edits and attached flags)
- `bun -e` / `-p` / `--eval` / `--print` (respecting `canonic/bun`'s own
  `inline_code` choice when the Bun pack is installed)

Startup environment overrides (`RUBYOPT`, `RUBYLIB`, `PERL5OPT`, `PERL5LIB`,
`PERLLIB`, `BUN_OPTIONS`, `NODE_OPTIONS`), unlisted flags, opaque shell
substitutions, piped downloads and running outside approved write folders
continue to ask or be refused.

## Shell version queries

`bash --version` and `zsh --version` (including standard system and Homebrew
paths) are allowed when `--version` is the only argument (`shell-version`).
Any additional argument or option continues to ask.

## Recursive `grep` and separate `-C`/`--context` scoping

`read-grep-context-stdin`, `read-grep-context-files`, `read-grep-context-long-files`,
`read-grep-context-separated`, `deny-grep-context` and `deny-grep-context-leading`
now match only invocations that actually pass a separate `-C` or `--context`
option (disallowing attached `-C3`/`--context=3` on those rules so attached
recursive searches over `.` stay decided by `read-grep`). Recursive searches
such as `grep -rn "needle" .` are allowed by `read-grep`, and unverified
non-`-C` wildcards such as `mkdir -p logs && grep -iE 'digest' logs/*.log`
(and `grep -n Acme ../*.md`) fall through to `shared-review-rg` (`ask`) instead
of being hard-denied.

## Multi-source `cp -R` from approved read-only roots

`cp -R` (and other reviewed `cp` flags) with 2 to 15 sources from approved
`access_paths.read` roots into a final destination in approved `access_paths.write`
folders is now allowed via `copy-cp-options-3`..`copy-cp-options-16`, checking
every source operand against read roots and the final operand against write
roots (excluding `.git`, `.shield`, `.env`, `.mcp.json`, `.codex`,
`.claude` and protected credential folders). Copies with 17–256 operands
continue to use `copy-cp-options-many`, and symlink-following flags (`-L`,
`-H`), `-t`, `--parents`, outside paths and protected targets continue to ask.

## `awk` patterns and strings containing `>>`

`read-awk-expressions` now allows `>>` inside `/regex/` and `"string"`
literals (such as `awk '/>>>>>>>/{print}'`, multi-rule conflict-marker filters,
and `awk '{print ">>>"}'`) while continuing to ask on actual `>` or `>>`
output redirections outside strings and regexes.

## `sed` substitutions with `,`, `@` and `:` delimiters

`s` and `y` commands in read, stdin, in-place edit, backup and block `sed`
rules now accept `,`, `@` and `:` delimiters alongside `/`, `|` and `#`
(and `write-sed` accepts `,`), such as `sed 's,src/,,g'`. The GNU `e`
command/flag, outside or protected targets, ambiguous delimiters (`\`, `;`,
`{`, `}`, alphanumerics, whitespace), delimiters inside brackets (including
`[:class:]` under `:`) and unattached `-i .bak` suffixes continue to ask or
be denied.

Other decisions follow [0.21.32](../0.21.32/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-shell-scripts.test.mjs`.
