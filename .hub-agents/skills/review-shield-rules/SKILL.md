---
name: review-shield-rules
description: Review the commands this session ran against Shield, then fix each recurring prompt or refusal at its owner — a project rule, a pack setting, a pack fix or issue in canonic2/shield-registry (this repository), a Shield bug in canonic2/canonic, or (rarely) a local override. Use when asked to review the session's commands or update Shield rules.
disable-model-invocation: false
---

# Review the session and update Shield rules

Generic pack behavior belongs in `canonic2/shield-registry`. Use a declared
pack setting when it covers the need. Reserve custom rules for the project's
own scripts, workflows, or resources. Frequent use of a generic command does
not make it project-specific. Apply policy changes through Shield's review
and approval workflow.

## 1. Inventory

Shield already records every request it decided, so build the inventory from its tools, not
by listing the session's commands from memory:

- `suggestion_list` with the session's `session_id` gives the recorded Ask requests grouped
  into command families, with their variants and related rules. Use the agent host's own
  session id (the one `request_list` and history entries show under `provenance.session_id`),
  not the `session-…` reference in Shield's hook messages, which matches nothing. Without a
  session id, it lists recent families across sessions; keep the ones from this session.
- `history_list` with `denied: true`, and again with `approved: true`, finds refusals and the
  Asks the user approved, including MCP and file-access requests. Follow `cursor` until
  the entries predate the session. It has no session filter and can return far more than
  `limit`; when the result is saved to a file, keep this session's entries with `jq` on
  `provenance.session_id`. `history_show` with an `entry_id` gives one entry's full
  decision, rule and observations.
- `request_list` shows requests still waiting for the user.

Use the session transcript only to fill in what Shield cannot know: what each family was for,
and whether the same action was approved twice (a double ask), for example by Shield and then by
the host.

For each family record:

- the exact form as it ran (one representative, plus the variants that matter);
- what happened: asked, denied or blocked, with Shield's message and rule id, and any double
  ask;
- what it was for, and whether it will recur (documented workflow, routine check) or was a
  one-off.

Commands that ran without a prompt need no review.

## 2. Find the deciding rule

The history entry shows which rule decided at the time. The policy may have changed since,
so for each family that asked, was denied or was blocked, call `policy_evaluate` with the exact
argv (or `kind: shell` for a full shell line) and the project root as `cwd`. Record the
decision and the applied match: `rule_ref.scope` (`custom` or `pack`), the pack id and
version, the rule id and its reason, and any unmet requirement. Read a matched custom rule
with `rule_list` and its `rule_ref`; do not page the whole `rule_list` (it includes every
pack rule and is too large). Preview-only gaps (for example environment evidence a preview
cannot see) are not failures: check whether the real call ran.

## 3. Classify each family

| Finding | Owner | Action |
| --- | --- | --- |
| Should stay reviewed: code from outside the project, secrets, production or hosted targets, destructive or outward-facing effects | Nobody | Keep the Ask or Deny; say why in the report. |
| Agent misuse: an unquoted glob, a form Shield does not model when a supported one exists | The agent | Note the supported form; no rule. Unclear guidance that caused it is a Shield documentation bug. |
| A pack setting covers it (repository lists, trusted contexts, other declared variables) | The project | `pack_info` with `view: settings`, then `pack_configure` with `review: true`. |
| The pack makes the wrong decision for a request it owns, or gives misleading feedback | The pack's publisher | Keep the pack's decision pending an upstream fix. Reuse an existing registry issue, or follow step 5. |
| A custom rule overrides generic pack behavior | The pack's publisher and project policy | Propose removing the override through Shield and route the finding to the registry. |
| Shield itself is wrong: crash or hang, contradictory decision, unhelpful or wrong error, docs that do not match behavior, a tool that cannot do what its docs say | Shield | Issue in `canonic2/canonic` (step 5, same redaction rules). |
| Double ask: one action prompted the user twice, for example Shield asked and then the MCP server (or the host) asked again for the same call | Shield | Always a bug, even when both prompts were approved: issue in `canonic2/canonic`. Record both prompts, which surface raised each, and their order. |
| Recurring, project-specific and safe, with no pack that should own it | The project | Project custom rule (step 4). |
| A personal or machine-specific preference (for example one developer's local tool) | That developer | Local rule: the same proposal with `"layer": "local"`. Rare; say why it is not a project rule. |

For example, generic Compose validation with `hub config check --lenient`
belongs to the Hub pack. Keep the pack's current decision while the registry
handles the finding.

## 4. Propose project or local rules

Follow the `shield:custom-rules` skill. In addition:

- Prefer a pack setting. For a project-specific need, edit an existing custom
  rule or propose a new one. For an existing generic override, propose its
  removal with `policy_propose` and confirm that the comparison restores the
  pack decision.
- Keep each rule to the reviewed operation and its observed variants: `exact` for a fixed
  command, `options` or a bounded `prefix` for reviewed flags, `argument_paths` requirements
  to keep path operands inside the project. Never `prefix` a script runner without bounds.
- Name no absolute or machine-specific paths; use `cwd` with the project root.
- A command that runs code Shield cannot inspect (an interpreter such as `node`, or a package
  runner) still asks under a plain Allow rule. If the code is project-owned and reviewed, set
  `trust_execution: true` with a literal executable, a project `cwd`, an argument grammar that
  checks the whole command, and an environment requirement such as
  `{unset_or_empty: [NODE_OPTIONS]}`; see "Trust a bounded command that executes code" in
  Shield's `policy-rules.md`. After applying, rerun the original command once to confirm it
  no longer prompts.
- Within custom rules the more specific match wins, and on a tie `ask` beats `allow`. Check
  whether an existing custom rule (for example `registry-node-scripts`, which trusts
  `node scripts/<name>.mjs` from the project root) would tie with the new one, and use a more
  specific match or edit that rule.
- Put all of this review's rules in one `policy_propose` batch with `command_checks`: each
  observed form that should pass, a second valid variant, and a nearby form that must still
  ask or deny. Check the comparison, then pass `apply_arguments` (including `review`)
  unchanged to `policy_apply` for the user's confirmation.
- If the user declines, do not propose the same or a broader rule again.

## 5. Fix or file pack issues in `canonic2/shield-registry`

Fix a pack here when the user asks for that change. See `docs/maintaining.md`
and `CONTRIBUTING.md`. File an issue only when the user explicitly authorizes
filing. Otherwise return a sanitized draft with its title, body, and
`canonic2/shield-registry` as the destination. Shield defects go to
`canonic2/canonic`.

1. Search first with plain terms (Shield refuses qualifiers, quotes and boolean operators):
   `gh issue list -R canonic2/shield-registry --state all --limit 200 --search <term>`, for
   example the executable and the rule id. Reuse and link an existing issue.
2. One issue per distinct wrong decision. Title: `[<Pack> pack] <observable decision> for
   <form>`, for example `[Baseline pack] grep with -A NUM after the pattern is denied`.
3. Body sections, in a scratch Markdown file:
   - **Summary and impact**: the pack, the decision, and what it blocks in ordinary work.
   - **Environment**: the pack id and version, the profile (for example `recommended`), the
     Shield version when known, OS and architecture, and the agent host.
   - **Request**: the argv or shell line after redaction, and the `cwd` relative to the project.
   - **Observed decision**: decision, rule id, its reason and any unmet requirement, as
     `policy_evaluate` reported them.
   - **Expected decision**: what the pack should decide and why (the operation's actual
     effects, the pack's own reason text, comparable forms it already allows).
   - **Supported alternative**: a command or workflow observed to work, if any.
4. When filing is authorized, use
   `gh issue create -R canonic2/shield-registry --title '<title>' --body-file <scratch file>`.
   Shield defects go to `-R canonic2/canonic` with the same structure.

The issue is public, so nothing specific to this project or machine may appear in it: no
credentials, customer or tenant data, project, product, package or repository names, ticket
keys, private paths, internal hostnames, ports, or code and configuration excerpts. Use
placeholders that keep the triggering shape (`<project>/src/app.ts`, `<scratch>/out.json`).

## 6. Report

- The inventory as a table: command family, before, after, and why.
- Rules and settings changed, with their ids, and the boundary checks that passed.
- Issues created or reused, with links, under **Tool bugs** (pack and Shield defects) or
  **Tool suggestions** (enhancements).
- What was kept as Ask or Deny, and any supported alternative command or
  workflow observed during the review.

To verify these findings and fix the ones that hold up (loosen packs, add
project rules, draft Shield issues), the user can run `/apply-shield-review`.
