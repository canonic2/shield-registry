# Baseline permissions 0.21.18

## Archives

`tar --file=ARCHIVE` gets the same decision as `tar -f ARCHIVE`. Listing
needs an archive in an approved readable folder. Creating needs approved members
and an archive in an approved writable folder. Give the archive once: a command
with both `-f` and `--file` is refused, because tar can use the second one.

```sh
tar --list --file=build/acme.tar.gz
tar --create --gzip --file=build/acme.tar.gz src
```

## gzip

All profiles allow gzip commands that only read: writing to standard output with
`-c`, listing with `-l`, testing with `-t`, and `gzcat` or `zcat`. Named
files need the same approved folders as `cat`. Standard input needs no file
check.

```sh
gzip -dc build/acme.log.gz
curl -s https://example.com/acme.json.gz | gunzip
```

`gzip FILE` and `gzip -d FILE` replace the file, so they stay outside these
rules, as do `--recursive` and `--suffix`.

## Temporary files

Loose and Recommended allow `mktemp` and `mktemp -d` with one template, such
as `mktemp -d /private/tmp/acme.XXXXXX`, when its folder is an approved writable
folder. Strict asks. Name the folder in the template: forms that choose it from
the environment, such as `mktemp -d` alone, `-t` and `-p`, stay outside this
rule.

Other rules match [Baseline 0.21.17](../0.21.17/README.md).

Generate with `npm run build:pack -- baseline`. Validate with
`npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-local-files.test.mjs`.

Licensed under MIT.
