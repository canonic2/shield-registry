# canonic/gate 0.2.18

Requires Shield `>=0.66.1, <1.0.0`.

Codex's sandbox can stop a Gate command from reaching Gate's manager or
state outside the project after Shield allowed it, so Codex asks again for host
access. This release adds the `codex_host_gate_status` setting. With it,
Shield publishes Codex prefixes so Codex runs these commands outside its sandbox
without asking:

- `gate status` and `gate diff`.

The prefixes cover these executable spellings:
`gate`, `/usr/bin/gate`, `/usr/local/bin/gate`, `/opt/homebrew/bin/gate` and
the per-user `~/.local/bin/gate`. Shield also writes the account's absolute
spelling of `~/.local/bin/gate`.

Enable the setting for the project:

```sh
shield pack configure canonic/gate --set codex_host_gate_status=enabled
```

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes. Without the setting nothing changes.

Shield still decides each full command, and no decision changes.
Gate's project-folder checks still apply: for example `gate status --project
/outside/repo` asks, and Codex refuses it under the prefix. Commits, pushes,
fetches, switches, sessions, setup and every other command export no prefix.

In Codex, a command a prefix covers can't be asked about: Shield refuses it
instead, and the agent can request a one-time approval. A prefix matches the
command's first words, so a leading option such as `--json` before the command
word falls outside it.

See [0.2.17](../0.2.17/README.md) for other decisions.

Generate with `node scripts/build-codex-host-access.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/codex-host-access.test.mjs`.
