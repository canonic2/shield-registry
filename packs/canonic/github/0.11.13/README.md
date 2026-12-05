# canonic/github 0.11.13

Download one exact artifact from a numbered workflow run in a listed repository.

```sh
gh run download 123456789 --repo acme/web --name deployment-evidence --dir dist/evidence
```

Every profile asks before extracting the artifact. Use an explicit approved
writable destination folder outside protected state. The repository, artifact
name and destination options each take a separate value and may appear once.
Artifact patterns and downloads without a run ID or artifact name are refused.

See [0.11.12](../0.11.12/README.md) for the previous release.

Generate with `node scripts/build-github-run-download.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-run-download.test.mjs`.
