# Baseline permissions 0.21.29

`mkdir` and `cp` are decided by the folders they use, not by a short list of
options. Folders and files inside the project or another approved folder need
no approval:

| Request | 0.21.28 | 0.21.29 |
| --- | --- | --- |
| `mkdir -p -m 700 build/acme`, `mkdir -pv build/acme` | Deny | Allow |
| `cp -R docs build/docs`, also `-r`, `-a`, `-p`, `-c` and `-f` | Deny | Allow |
| `cp -R docs .` or `cp -R . build/copy` | Deny | Ask |
| `cp -R docs /outside` | Deny | Ask |
| `cp` with another option, such as `-L`, `-H`, `-t FOLDER` or `--parents` | Deny | Ask |

`mkdir` outside the approved folders, in `.git` or in Shield's own folders is
still denied, as is a plain `cp` there.

## Copies that ask

A `cp` with only `-f`, `-i`, `-n` or `-v` is decided as before. With any
other option in the table, it asks when:

- the destination is or holds `.git`, `.shield`, `.env`, `.mcp.json` or agent
  settings such as `.claude`. The project's root does, so copy into a named
  folder;
- the source is or could hold credentials, such as `.ssh` or the project's
  root;
- there are several sources and one is outside the approved write folders.

Shield checks the destination you name. If that folder already holds a link with
the same name as a copied file, `cp` writes where the link points, and Shield
doesn't see it. A `cp` decided as before does check that link.

## Sed blocks

`sed` scripts can use `{…}` blocks and commands without arguments, such as
`n`, `N` and `q`. This edits the line after a match without a prompt:

```sh
sed -i '' '/^name = "acme"$/{n;s/1.0.0/1.0.1/;}' Cargo.lock
```

On Linux, write `sed --in-place SCRIPT FILE`. Files outside the approved
folders, in `.git` or holding credentials are denied, as for other scripts.
These ask:

- a block that names a file with `r`, `w` or the `w` flag, or runs a program
  with `e`;
- a block with the GNU spelling `sed -i SCRIPT FILE`, which macOS reads as a
  backup suffix and another script;
- any script, with or without a block, whose pattern holds its own delimiter
  inside brackets, such as `s/[/]/-/`. macOS and Linux read these
  differently, and some were allowed before. Use another delimiter:
  `s|[/]|-|`.

## Gate help

`gate discard --help` and `gate discard -h` no longer ask as a change to
Shield's policy files. Discarding the whole checkout or a policy file still asks.

## Searches by another file's age

With Shield 0.94.0 or later, `find docs -newer package.json` needs no approval,
also with `-anewer`, `-cnewer` and `-newermm`. Comparing with a file outside
the approved folders or in `.ssh` is still denied, as is every such search with
an earlier Shield.

Everything else follows [0.21.28](../0.21.28/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-copy-options.test.mjs`.
