# Contributing to Shield Registry

Contributions can fix a permission decision, cover a new tool, improve fixtures,
or make the registry easier to use. Start with an existing issue or
[open one](https://github.com/canonic2/shield-registry/issues/new/choose) when the
intended effects or scope need discussion. Search existing issues and pull
requests first.

## Choose the right change

- **Pack policy:** commands, MCP tools, profile decisions, scope and coverage.
- **Registry tooling:** source validation, signing, catalogs and publication.
- **Documentation:** usage, authoring and contributor guidance.
- **Shield engine or host integration:** use the
  [client repository](https://github.com/canonic2/canonic/tree/main/packages/shield).

For a security-sensitive finding, follow [SECURITY.md](SECURITY.md).

## Prepare a contribution

1. Read the affected pack's guide and compare its current tool interface with
   the policy. Record the exact operation, arguments and side effects, using
   official CLI/MCP documentation or the tool's source as evidence.
2. Find the canonical builder and independent fixture source in the
   [maintainer guide](docs/maintaining.md#choose-the-source). Read the builder's
   imports and destinations before running it. Preserve unrelated changes.
3. Reuse a suitable unpublished candidate, or prepare a new version. Published
   policy and companion assets are immutable, even for documentation fixes.
   Pack versions do not have to match tool versions.
4. Change policy and expected cases independently, then regenerate the selected
   artifacts with their documented entry points. Review the generated diff.

Keep each pull request focused on a coherent change. Several packs can belong
together when a shared interface or tool change affects them. Explain that
relationship rather than mixing unrelated updates.

## Review the permission boundary

Describe how the operation behaves under Loose, Recommended and Strict.
Decide by effect. A pack can't know every argument of every CLI, so it doesn't
try to. It allows safe paths, denies dangerous forms, asks for known
medium-risk forms, and allows the rest:

1. **Check paths.** Paths inside approved folders allow; paths outside them,
   and protected targets, ask or deny.
2. **Deny dangerous forms**: a known harmful effect such as destroying data,
   exposing credentials or changing system state.
3. **Ask for known medium-risk forms**, each named by a rule: publishing,
   pushing, changing global configuration, setting the clock.
4. **Allow the rest.** A tool's fallback is Allow; unknown subcommands and
   options pass. Strict may ask.

Don't turn a fallback into Ask and then allowlist routine commands to stop the
prompts: make the fallback Allow and name the risky forms instead. Include
malformed input, option ordering, separators, the fallback and scope escapes
where they affect the change.

- Missing coverage is never a reason to deny. Baseline runs a program no
  installed pack covers in Loose and Recommended and asks in Strict. An
  unknown form of a covered tool runs the same way, unless the tool can run
  code, write files or reach the network through it, such as `bash` or `curl`;
  then it asks. Deny only a known harmful effect or a protected target.
- A tool doesn't need to be installed, or to run on your platform, to be
  covered. Write rules from its documentation, such as Windows commands
  reviewed on macOS, and note the documentation version in the pack guide.
  Fixtures decide the arguments without running the tool.
- Links already inside an approved folder are trusted. A walk over that folder
  doesn't check where its descendant links point; a link named as a path
  operand is resolved and checked. Don't add rules or fixtures that treat
  existing project links as escapes. Protected entries reached by a walk, such
  as `.ssh`, still deny.

Fixtures should express independently reviewed behavior. Do not copy evaluator
output into expected cases or weaken tests to obtain a passing result. When
changing an MCP integration, cover both matching and nonmatching transports.
Its `permissions` allow every tool the pack allows or asks about and deny only
tools it always denies; see [MCP tool permissions](docs/maintaining.md#mcp-tool-permissions).
Codex executable prefixes work the same way: they stop Codex prompting and pass
each command to Shield; see [Codex executable prefixes](docs/maintaining.md#codex-executable-prefixes).

## Verify

Use Node 24+ and a Shield executable supporting the affected capabilities.
Install locked development dependencies if needed:

```sh
npm ci --ignore-scripts
```

Run the focused suite for your change, for example:

```sh
npm test -- --shield /absolute/path/to/shield tests/packs/shared/current-tool-packs.test.mjs
```

Use `tests/packs/github/github-graphql-pack.test.mjs` for GitHub GraphQL work, or the
corresponding test file for another capability. Record the command, Shield
version, result and any skipped or unverified behavior in your pull request.
Documentation-only changes need link/example inspection and `git diff --check`.
The full suite runs before signing; native host acceptance is a separate category.

## Submit for review

Explain the problem, resulting decisions and validation. For policy changes,
name the affected pack/version and give a concrete before/after example. Include
the builder, independent fixtures and regenerated source artifacts together.
Keep real credentials, private paths and identifying project data out of examples.

Maintainers handle signing and publication through the
[release workflow](docs/maintaining.md#publish). Do not hand-edit generated
`public/` artifacts or include signing keys and `.release.local.json` in a pull
request. A merged source change does not activate policy in consuming projects.

Contributions are covered by the repository's [MIT license](LICENSE).
