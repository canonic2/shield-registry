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

## Programs no pack covers

A program that no installed pack covers runs in Loose and Recommended and asks
in Strict. Missing coverage is no reason to refuse, so this works:

```sh
openssl x509 -inform der -noout -subject -in certificates/acme-ca.cer
```

A form of a tool Baseline knows but can't parse asks instead of being refused,
and the prompt names the command and its targets. That covers unrecognized
options of `sed`, `jq`, `tar`, `curl`, `rsync`, `sudo` and the other tools
Baseline has rules for. So do shells and interpreters it has no rules for:
`dash`, `ksh`, `fish`, `csh`, `tcsh`, `mksh`, `perl`, `ruby`, `pwsh` and
`osascript`. Shield's operator commands, and programs named like Shield, are
still refused. Codex hands those shells and interpreters to Shield through
executable prefixes, like Baseline's other tools, and Shield still asks.

Requires Shield `>=0.86.0, <1.0.0`.
Other behavior follows [0.21.19](../0.21.19/README.md).

Regenerate with `npm run build:pack -- baseline`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/baseline/baseline-find-follow-links.test.mjs`.
