# canonic/github 0.11.17

With the repository setting, Loose and Recommended export the Codex prefix
`gh issue comment`, so Codex runs an allowed comment such as
`gh issue comment 123 -R OWNER/REPO --body-file comment.md` without a separate
network prompt. Shield still decides the full command: a listed repository,
one issue number and the listed options are required; unlisted or missing
repositories are refused. Strict asks and exports no prefix. Without the
repository setting, issue comments keep their earlier decision and Codex keeps
asking for network access.

See [0.11.16](../0.11.16/README.md) for other decisions.

Generate with `node scripts/build-github-issue-comment-prefix.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/github-issue-comment-prefix.test.mjs`.
