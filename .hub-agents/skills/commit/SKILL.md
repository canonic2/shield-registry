---
name: commit
description: Stage the requested scope in the Shield Registry repository and record it with a Conventional Commits message.
disable-model-invocation: true
---

# Commit

Do only two things: stage the requested scope and commit it. Do not review code,
run checks or tests, fix files, audit changes, or request routine confirmation.
Use the conversation context for the message. Read only the status information
needed to select the requested files.

Use the scope from the conversation. Use the command reference below instead of
routine `--help` calls or documentation searches. Run commands from the
repository root.

1. **Stage.** Run `git add -- <paths...>` for the user's scope. Use `git add -A`
   only when the user requests the whole repository. Preserve unrelated work,
   including already staged changes; do not include it in the commit.
2. **Commit.** Write a Conventional Commits subject and a short bullet list
   summarizing the staged changes. Run
   `git commit -m "<subject>" -m "<change list>"` on the current branch. Pass
   the entire list as one argument with real line breaks. Use another `-m` for
   any footer. Include no agent attribution. If the commit fails, report the
   failure without starting a repair workflow or bypassing hooks.

## Registry scope

- A pack candidate is one unit: its generated `packs/canonic/<pack>/<version>/`
  directory, its builder and cases under `src/packs/`, its test under
  `tests/packs/`, its `release.json` entry and its row in
  `docs/maintaining.md`. Stage them together.
- `release.json` and `docs/maintaining.md` can hold several candidates. When
  only some candidates are in scope, stage the matching hunks with
  `git apply --cached` from a filtered `git diff` patch rather than the whole
  file.
- Skills are edited in `.hub-agents/skills/`; stage that source, never the generated
  `.claude/skills/` or `.agents/skills/` copies.
- Never stage `.shield/` private state, `.release-tested.json`, private keys or
  `.claude/settings.local.json`. Stage `.shield/config.yml` or
  `.shield/shield.lock` only when the user names them.
- Leave `public/` and the catalog sequence to the release command
  (`publish-packs`); do not commit them by hand.

## Commit messages

Use `type(scope)!: summary`. Omit `(scope)` when no single pack or area fits
and omit `!` for compatible changes. Use a lowercase type and scope, such as a
pack name (`github`, `baseline`), `release`, `schema` or `skills`, and an
imperative summary without a trailing period. Keep the full subject to 60
characters or fewer.

- Use `feat` for new capabilities and `fix` for corrected behavior.
- Use `docs` for documentation, `test` for tests, `refactor` for restructuring,
  `perf` for performance, `build` for build or dependency changes, `ci` for CI,
  `style` for formatting, and `chore` for other maintenance.
- Follow the subject with a blank line and one to three short `-` bullets.
  Summarize concrete changes in that commit and group related edits. Use one
  bullet for a single change. Name pack versions in the bullets.
- Mark a breaking change with `!` and add a `BREAKING CHANGE: ...` footer
  explaining the impact and what consumers need to change. Separate the footer
  from the list with a blank line.

```text
feat(github): add Codex prefixes for allowed gh commands

- Add GitHub 0.11.23 with prefixes for every allowed network read
- Export write prefixes only with the repository setting
```

```text
fix(baseline): allow parse-only shell syntax checks

- Add Baseline 0.21.13 allowing bash, sh and zsh -n on approved scripts
```

## Commands

```sh
git status --short --untracked-files=all -- <paths...>
git diff --cached --name-only
git add -- <paths...>
git commit -m "<subject>" -m "<change list>"
```

The second command lists staged paths only; use it when the index state is
unknown. Reuse a known index state instead of rediscovering it.

Report the branch, short commit hash and subject. Do not push, tag or open a
pull request unless requested.
