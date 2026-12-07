# canonic/hub 0.1.25

Requires Shield `>=0.66.1, <1.0.0`.

Codex's sandbox can stop a Hub command from reaching Hub's manager or
state outside the project after Shield allowed it, so Codex asks again for host
access. This release adds the `codex_host_hub_inspection` setting. With it,
Shield publishes Codex prefixes so Codex runs these commands outside its sandbox
without asking:

- `hub workspace list` and `hub workspace show`.
- `hub task show`, `hub task history` and `hub task step list`/`next`.

The prefixes cover these executable spellings:
`hub`, `hub.exe`, `/usr/bin/hub`, `/usr/local/bin/hub`, `/opt/homebrew/bin/hub`
and the per-user `~/.local/bin/hub`. Shield also writes the account's absolute
spelling of `~/.local/bin/hub`.

Enable the setting for the project:

```sh
shield pack configure canonic/hub --set codex_host_hub_inspection=enabled
```

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes. Without the setting nothing changes.

Shield still decides each full command, and no decision changes.
Hub's working-folder and path checks still apply. Workspace creation,
preparation and removal, task changes, processes, agents, setup and every other
command export no prefix.

In Codex, a command a prefix covers can't be asked about: Shield refuses it
instead, and the agent can request a one-time approval. A prefix matches the
command's first words, so a leading option such as `--json` before the command
word falls outside it.

See [0.1.24](../0.1.24/README.md) for other decisions.

Generate with `node scripts/build-codex-host-access.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/codex-host-access.test.mjs`.
