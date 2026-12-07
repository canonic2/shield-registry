# Shield Registry

Permission packs for Shield, signed and published to GitHub Pages. Start with
[docs/maintaining.md](docs/maintaining.md) for changing, validating and
publishing packs.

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
- Published versions are immutable. A fix to one is a new version.

Keep `AGENTS.md` and `CLAUDE.md` identical.
