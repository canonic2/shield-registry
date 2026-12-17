# canonic/github 0.11.28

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
   extensions (Loose allows these); codespaces and other agents; deletion; and
   `--jq` expressions that read the environment.
4. **Everything else is allowed** in Loose and Recommended. Strict asks, except
   for the reads it lists and, with the setting, plain REST reads.

An unknown first word, such as `gh acme`, is an installed extension or alias.
It runs its own program, so it asks.

With the setting, some requests name no repository but can return data from all
of them: `gh status`, `gh repo list`, `gh api user/repos`, `search/...`,
`notifications` and GraphQL roots such as `viewer`. These ask, and Strict
refuses them. Other endpoints, such as `user` or `meta`, are allowed. This
list of account-wide endpoints is a named one, so an endpoint it misses is
allowed.

MCP, `actionlint`, release download path checks and the other settings are
unchanged.

Requires Shield `>=0.79.0, <1.0.0` with the declared capabilities.
See [0.11.27](../0.11.27/README.md) for Codex CLI approval and
[0.11.26](../0.11.26/README.md) for the earlier tool policy.

Regenerate with `npm run build:pack -- github`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/github/github-allow-by-default.test.mjs`.
