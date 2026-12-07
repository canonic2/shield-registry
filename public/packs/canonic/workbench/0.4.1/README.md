# canonic/workbench 0.4.1

Requires Shield `>=0.66.1, <1.0.0`.

Codex's sandbox can stop a Workbench command from reaching Workbench's manager or
state outside the project after Shield allowed it, so Codex asks again for host
access. This release adds the `codex_host_workbench_capture` setting. With it,
Shield publishes Codex prefixes so Codex runs these commands outside its sandbox
without asking:

- `workbench page screenshot`, `sheet`, `snapshot`, `console`, `check`,
  `inspect` and `compare`, which render a page in Workbench's private browser
  and capture or read it.
- `workbench image list`, which renders a page and lists its images.

The prefixes cover these executable spellings:
`workbench`, `workbench.cmd`, `workbench.exe`, `/usr/bin/workbench`,
`/usr/local/bin/workbench`, `/opt/homebrew/bin/workbench` and the per-user
`~/.local/bin/workbench`. Shield also writes the account's absolute spelling of
`~/.local/bin/workbench`. The VS Code extension's versioned launcher and the
Windows per-user `workbench.cmd` path can't be written as a literal prefix, so
Codex still asks for host access for them.

Enable the setting for the project:

```sh
shield pack configure canonic/workbench --set codex_host_workbench_capture=enabled
```

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes. Without the setting nothing changes.

Shield still decides each full command, and no decision changes.
Workbench's path, runtime-override and agent-setup checks still apply: for
example `workbench page screenshot pages/jobs.html --project /outside/site` asks,
and Codex refuses it under the prefix. `page start`, `page interact`,
`image edit`, `mcp setup` and every other command export no prefix.

In Codex, a command a prefix covers can't be asked about: Shield refuses it
instead, and the agent can request a one-time approval. A prefix matches the
command's first words, so a leading option such as `--json` before the command
word falls outside it.

See [0.4.0](../0.4.0/README.md) for other decisions.

Generate with `node scripts/build-codex-host-access.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/codex-host-access.test.mjs`.
