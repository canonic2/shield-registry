# canonic/testrun 0.2.19

Requires Shield `>=0.66.1, <1.0.0`.

Codex's sandbox can stop a Testrun command from reaching Testrun's manager or
state outside the project after Shield allowed it, so Codex asks again for host
access. This release adds the `codex_host_testrun_browser` setting. With it,
Shield publishes Codex prefixes so Codex runs these commands outside its sandbox
without asking:

- `testrun browser connect`, `disconnect` and `cancel`, which start and stop
  Testrun's isolated browser.
- `testrun browser status`, `list` and `doctor`, and `testrun observe`, which read
  the browser's and device's state.

The prefixes cover these executable spellings:
`testrun`, `testrun.exe`, `/usr/bin/testrun`, `/usr/local/bin/testrun`,
`/opt/homebrew/bin/testrun` and the per-user `~/.local/bin/testrun`. Shield also
writes the account's absolute spelling of `~/.local/bin/testrun`. The Windows
per-user path and the `windows_executable` setting can't be written as a literal
prefix, so Codex still asks for host access for them.

Enable the setting for the project:

```sh
shield pack configure canonic/testrun --set codex_host_testrun_browser=enabled
```

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes. Without the setting nothing changes.

Shield still decides each full command, and no decision changes.
Testrun's host-file checks still apply: for example `testrun browser connect
--microphone-fixture=/outside/acme.wav` asks, and Codex refuses it under the
prefix. `browser send`, `browser fixture-register`, `act`, builds,
installation, setup and every other command export no prefix.

In Codex, a command a prefix covers can't be asked about: Shield refuses it
instead, and the agent can request a one-time approval. A prefix matches the
command's first words, so a leading option such as `--json` before the command
word falls outside it.

See [0.2.18](../0.2.18/README.md) for other decisions.

Generate with `node scripts/build-codex-host-access.mjs`.
Validate with `npm test -- --shield /absolute/path/to/shield scripts/codex-host-access.test.mjs`.
