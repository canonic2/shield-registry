---
name: publish-packs
description: Publish pending Shield Registry pack updates through validation, build, signing, commit, push and confirmed GitHub Pages deployment, fixing failures along the way; report when nothing needs publishing.
disable-model-invocation: true
---

# Publish Shield packs

Publish all pending pack updates in this repository, whose `main` pushes to
`canonic2/shield-registry`. Run every command from the repository root.
Invoking this skill authorizes the release checks, the release commit, the push
to `main` and the Pages deployment. Do not stop for another publication
confirmation. Creating or editing this skill does not invoke it.

The registry's release command does the work: `docs/maintaining.md` under
**Publish** describes it. Follow its current contract where it differs from
this skill.

## Find pending work

1. Run `git status --short --branch --untracked-files=all`. Stop on conflicts,
   a branch other than `main`, or local `main` behind or diverged from
   `origin/main`.
2. Run `npm run release -- canonic/NAME@VERSION --preflight` with any pending
   pack, or with the latest published one when none is apparent. It lists every
   pending manifest entry and authenticates the live registry.
3. When a pending pack's files changed in the last few minutes and another
   session may still be editing it, ask the user whether to include it.
   Published versions can never change.
4. Report **Nothing to publish** only when preflight lists no pending pack, the
   working tree is clean, `main` matches `origin/main` and
   `npm run release -- --check-live` passes.

## Publish

Each pending pack needs its manifest entry in `release.json` and its row in the
root README's pack table. Then run one command with any pending reference. It
covers the whole batch, takes minutes, and is best run in the background:

```sh
npm run release -- canonic/NAME@VERSION --publish
```

It admits every pending pack, runs the tests the change affects, signs
`public/`, commits the tested release files, pushes `main` without force, waits
for the **Validate and publish registry** run for that commit and verifies the
live registry. It runs the full suite when the Shield version changed since the
last full run, or when files that any test can use changed, such as
`test-support/` or `schemas/`. Do not add test runs of your own, before or after.

To finish a release that is already signed, committed or pushed, run
`npm run release -- --publish`.

## Failures

Read the error and fix the cause, then rerun the same command; it resumes.

- A pending pack failing validation: correct its policy, generator, fixtures or
  guide to match the tool's behavior, regenerate it and rerun.
- A test that timed out (`ETIMEDOUT`): check the load with `uptime`. When other
  work keeps the machine busy, rerun the release with fewer workers, such as
  `--jobs 4`. Published packs that already passed aren't checked again.
- Files outside the release refused before the commit: they are someone else's
  work. Leave them alone and ask the user how to proceed.
- A failed workflow run: read its logs. Rerun the failed jobs for a transient
  runner, network or Pages failure with
  `gh run rerun RUN_ID --failed --repo canonic2/shield-registry`, then
  `npm run release -- --publish`. Fix a source failure in a new commit.

Never weaken or skip a check, copy evaluator output into fixtures, change a
published version's bytes, force-push, or commit local settings or keys. A fix
to a published pack is a new version. Stop and report when Shield, the
platform or a person refused an action, or when no fix keeps those guarantees,
saying what is local, committed, pushed or deployed and the action the user
can take.

## Report

Name the published pack versions, the catalog sequence, the commit, the tests
that ran and the deployment run link. Claim publication only after the command
verified the live registry.
