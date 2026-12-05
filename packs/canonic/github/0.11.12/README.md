# canonic/github 0.11.12

Loose and Recommended allow `gh run rerun RUN_ID --repo OWNER/REPO` when the
repository is listed in the pack's `repository` setting. Use `--failed` to
retry failed jobs. `-R` also selects the repository. Strict asks. Repository
scope refuses implicit selection, unlisted repositories, nonnumeric run IDs,
and other rerun options. See the [GitHub CLI manual](https://cli.github.com/manual/gh_run_rerun).

Other decisions follow [0.11.11](../0.11.11/README.md).

Generate with `node scripts/build-github-run-rerun.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-run-rerun.test.mjs`.
