# Shield Registry

Permission packs for Shield, signed and published to GitHub Pages. Start with
[docs/maintaining.md](docs/maintaining.md) for changing, validating and
publishing packs.

## Allow by default

No pack can know every argument of every CLI. Rules don't try to. Decide in
this order:

1. **Check paths.** Allow paths inside approved folders. Ask or deny paths
   outside them and protected targets.
2. **Deny dangerous forms**, ones with a known harmful effect: destroying
   data, exposing credentials, changing system state.
3. **Ask for known medium-risk forms**, named specifically: publishing,
   pushing, changing global configuration, setting the clock.
4. **Allow the rest.** A tool's fallback is Allow, so unknown subcommands and
   options pass.

Don't make a fallback Ask and then allowlist routine commands to stop the
prompts. Make it Allow and name the risky forms. Missing coverage is never a
reason to deny. Unknown forms ask only when the tool itself can run code,
write files or reach the network through them, such as `bash` or `curl`.

## Settings default to loose

A pack setting is one onboarding question about one decision people will
disagree on. Its declared `default` is the value that allows. Its question is
worded so that "yes" keeps that default, and the stricter value turns on an
Ask or Deny rule through `when`. Never add level or preset settings, and never
let a setting relax a Deny or a path check. Packs that cover the same operation
share setting names. See
[Settings and onboarding](docs/maintaining.md#settings-and-onboarding).

Settings that change remote infrastructure or data are the exception: they
default to `ask`, because a mistake there reaches systems the project cannot
restore from Git. Take them from `src/packs/shared/remote-settings.mjs`.
Reading stays allowed, except commands that show secrets.

When a routine action asks and projects will disagree about it, add a setting
instead of a project rule. Before its default allows, gate the forms the Ask was
protecting against, such as bypass options and local files sent elsewhere. Follow
[Add settings to a pack](docs/maintaining.md#add-settings-to-a-pack).

## One candidate per pack

Batch every unpublished change to a pack into one pending version, its
candidate. Never stack a new version on another unpublished one.

- Before changing a pack, run `git status` and compare `release.json` with
  `public/catalog.json`. A pack with a pending version in the working tree or
  an unmerged branch already has its candidate.
- Extend that candidate: update its builder, cases and tests, regenerate it in
  place, and update its row in `docs/maintaining.md`. Its version and its
  `release.json` entry stay as they are.
- Create a new version only when the pack has no unpublished candidate. Base it
  on the latest published version.
- Each pack gets at most one candidate, and candidates for different packs
  ship together in one release.
- Published versions are immutable. A fix to one is a new version. Only an
  explicit withdrawal removes one, and a withdrawn version is never reused.

## Test only what changed

A full run takes a long time, and the release runs every test the change can
affect before it signs anything. While working:

- Run only the tests of the packs or tools you changed. Pass every file to one
  `npm test` command: each command prepares the schemas again.
- Don't run `tests/registry`, `tests/packs/shared` as a whole or the full suite
  to be safe, to commit or to close an issue. Run them when you changed what they
  test, such as `schemas/` or `src/registry/`.
- When a test times out, check `uptime` first. On a busy machine, rerun that file
  alone before you suspect the change.
- A new test must not repeat work for every published version. Published versions
  don't change, so remember what passed. See
  [Keep tests fast](docs/maintaining.md#keep-tests-fast).

Keep `AGENTS.md` and `CLAUDE.md` identical.
