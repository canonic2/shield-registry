# Git permissions 0.13.7

Loose and Recommended allow a whitespace check of approved files with
`git diff --no-index --check`. Use `/dev/null` as the first file to check a
new file that Git doesn't track yet:

```sh
git diff --no-index --check /dev/null src/new_file.rs
git diff --no-index --check old/config.yml new/config.yml
```

Both files must be regular files in approved folders and outside protected
paths such as `.git`, `.env` and `.ssh`. Folders, `--output`,
`--ext-diff`, `--textconv` and other no-index forms still ask. Strict asks
for every no-index comparison.

Other decisions follow [0.13.6](../0.13.6/README.md).

Generate with `npm run build:pack -- git`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/git/git-no-index-check.test.mjs`.
