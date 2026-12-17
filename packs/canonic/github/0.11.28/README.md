# canonic/github 0.11.28

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Variables are now settings, with the same names and values: `repository`,
`repository_writes`, `unlisted_reads`.

## Allowed by default

Earlier versions asked about, or with the repository setting refused, every
command, option and API endpoint they didn't list, such as `gh api rate_limit`.
CLI requests are now decided in this order:

1. **Repository.** With the `repository` setting, a request that names another
   repository is refused: `-R`, a URL, `OWNER/REPO#N`, a REST path, a GraphQL
   `repository(owner, name)` root or a search qualifier. So is a command that
   would take the repository from the local checkout, and a REST path that hides
   its target behind dot segments, escapes, placeholders or a full URL.
2. **Credentials.** Printing a token is denied.
3. **Known risks ask.** API writes, request bodies, custom headers and other
   hosts; releases, gists, pull request reviews and workflow runs; new, forked,
   synced and cloned repositories; credentials, keys, secrets, aliases and
   extensions; codespaces and other agents; deletion; and `--jq` expressions
   that read the environment.
4. **Everything else is allowed.**

An unknown first word, such as `gh acme`, is an installed extension or alias.
It runs its own program, so it asks.

With the setting, some requests name no repository but can return data from all
of them: `gh status`, `gh repo list`, `gh api user/repos`, `search/...`,
`notifications` and GraphQL roots such as `viewer`. These ask. Other endpoints, such as `user` or `meta`, are allowed. This
list of account-wide endpoints is a named one, so an endpoint it misses is
allowed.

MCP, `actionlint`, release download path checks and the other settings are
unchanged.

See [0.11.27](../0.11.27/README.md) for Codex CLI approval and
[0.11.26](../0.11.26/README.md) for the earlier tool policy.

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-allow-by-default.test.mjs`.
