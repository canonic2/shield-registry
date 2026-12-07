# canonic/github 0.11.22

Download all artifacts from a numbered workflow run in a listed repository:

```sh
gh run download 123456789 -R acme/web --dir dist/evidence
```

From an approved writable subfolder, `gh run download 123456789 -R acme/web`
uses that folder. Use `--dir` from the project root. Every profile asks before
extraction. For a single named artifact, supply `--name` and `--dir`.

Use GitHub CLI 2.102.0 or later for symlink-safe extraction, or extract into
a newly created private folder. [GitHub CLI advisory](https://github.com/cli/cli/security/advisories/GHSA-39wj-f2f4-978v).

See [0.11.21](../0.11.21/README.md) for other decisions.

Generate with `node scripts/build-github-run-download-all.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-run-download-all.test.mjs`.
