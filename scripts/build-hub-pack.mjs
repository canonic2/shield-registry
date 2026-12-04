import {mkdir, writeFile, copyFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {version, engine, hubPack, windowsCommand} from './hub-policy.mjs';
import {hubCases} from './hub-cases.mjs';
import {splitCaseFiles} from './fixture-files.mjs';
import {helpGuide} from './help-rules.mjs';

export const directory = new URL(`../packs/canonic/hub/${version}/`, import.meta.url);

export function guide() {
  return `# Hub permissions ${version}

Reviewed against the Hub 0.75.0 CLI and MCP catalog and its agent milestone
feed (\`agent watch\`, \`agent wait\` and \`agent_wait\`). The
\`canonic/box\` pack covers the \`box\` executable.

Pack 0.1.20 lets workspace agents delegate to other agents without anyone
present. In Recommended, arbitrary programs in a workspace (\`process exec\`,
\`shell\`, CLI plugin workflows and launch, an explicit \`--claude-bin\`) and
prompts to running agents (\`agent message\`, \`agent_message\`) are allowed,
where earlier versions asked. Strict still asks. These programs run outside
Shield's command rules, so a project that needs every command reviewed should
use Strict. Where Hub asks its user itself, through its MCP confirmation form or
terminal review, Shield does not ask again.

Requires Shield \`${engine}\` with \`argument-paths-v1\`, \`field-paths-v1\`
and \`preconditions-v1\`.

The default macOS and Linux CLI installation at \`~/.local/bin/hub\` uses the
same rules and path checks as \`hub\` on PATH. On Windows, the same rules
apply to \`hub.exe\` on PATH.

${helpGuide('hub', 'agent')}Task summaries use the inspection decision. They read committed task content
and can ask the existing local manager for live runtime state.

The workspace MCP headers helper uses the routine decision and can start the
same-user loopback passthrough. The optional \`--port\` must match the user's
Hub configuration and keeps the routine decision. Requiring catalog support
with \`--catalog\` keeps the same decision. The workspace MCP stdio
launcher uses the arbitrary-program decision because its launch data supplies
an executable.

If the running listener lacks workspace MCP or catalog support, Hub directs the
user to run \`hub mcp auth manager drain\` and reconnect once it stops. Draining
refuses new connections and finishes in-flight requests. Both \`drain\` and
\`stop\` use the routine decision.

Starting an agent in a workspace checkout, through CLI \`agent start\` or MCP
\`agent_start\`, is allowed in every profile. It is the ordinary way to put an
agent to work in a workspace, and the started agent runs under the policy of
that checkout. Pack 0.1.16 allows it in Recommended and Strict, where earlier
versions asked. A \`--prompt-file\` in a protected location or outside the
approved read roots still asks in every profile. Sending a prompt to a running
agent with \`agent message\` uses the arbitrary-program decision. The
\`hub -w WORKSPACE -- COMMAND\` terminal command that Hub returns for hosts it
cannot start keeps the unlisted decision.

Hub 0.74.0 can start an agent's session in a Shield mode with
\`agent start --shield-mode MODE\` or MCP \`agent_start\` with \`shield_mode\`.
Both keep the agent-start decision in every profile. \`deny-asks\` only makes
the session stricter. Hub obtains \`allow-asks\` and \`allow-all\` launch tokens
from Shield, which requires the user's confirmation in its own terminal form;
the MCP call starts no agent and returns that terminal command instead. Hub
validates the mode. A \`--prompt-file\` with any mode keeps its path checks.

On macOS, CLI \`agent start\` hands the terminal to a private worker,
\`hub agent-terminal-owner\`, which starts an agent from the launch request on
its standard input. Invoking it directly asks in every profile from any
working directory, like the private hook worker.

A workspace agent posts progress, a question, a blocker or completion with CLI
\`agent report KIND TEXT\` or MCP \`agent_report\`. The report is added to the
task's messages and notifies the connection that started the agent. It runs
nothing and grants no approval, so it uses the routine decision of other task
edits. Pack 0.1.17 adds it; earlier versions asked about the unknown tool in
Recommended and Strict.

Following an agent observes it. \`agent watch EXECUTION\` prints its milestones,
\`agent wait EXECUTION\` and MCP \`agent_wait\` stop at the first matching one,
and none of them answers a prompt, writes to the terminal or changes the task.
They are inspection, allowed in every profile, with any \`--since\`,
\`--events\`, \`--state\` or \`--timeout-ms\`; Hub validates those values.

On macOS, starting a supported local CLI agent in a managed terminal uses the
same agent-start decision, including launches with a prompt for the operator
to enter. Reading bounded output owned by the calling MCP connection is
inspection, allowed in all profiles. The CLI attachment asks from any working
directory because it takes keyboard control, including native login and
approval prompts. The same decision covers \`--resume-capture\`, which makes
future output visible to the originating MCP connection after a private attachment.

Hub Proxy reads can list projects, gateway state and redacted deliveries from
\`https://app.canonic.sh\` through CLI or MCP. Selecting a different controller
origin or a private trust root asks in all profiles. Signing in, revoking a
login, enrolling a connector and changing hosted endpoints or public routes
also ask in all profiles. The standalone \`hub-proxy-connector\` development
binary follows the project's ordinary Shield policy.

Endpoint creation, rename, pause, resume and deletion, route creation and deletion,
connector revocation, logout and connection-owned connector start/stop are reviewed
through MCP in all profiles. The MCP login tool signs nothing in: it returns
the terminal command the user runs, so pack 0.1.20 allows it in every profile.
CLI \`proxy login\` still asks.

Project setup creates missing Hub configuration, registers this directory and
publishes agent integrations in one call. A full project setup review also
authorizes publication of the same configuration in future managed checkouts.
Full unattended CLI setup with \`--yes\` asks in all profiles. Interactive CLI
and MCP setup keep their routine decisions and present Hub's own review.
The earlier project unattended fixture allowed this form in Loose and
Recommended. Pack 0.1.15 asks because approval now extends to future checkouts.
Repeat \`--server\` to publish selected server definitions. The MCP \`setup\`
tool accepts \`servers\` or lets the host user choose with \`select_servers\`.
The separately named MCP setup preview stays inspection. An unattended
\`setup\` or \`mcp setup\` with \`--scope user\` asks in every profile because it
can write the account's personal agent settings. Hub requires confirmation in a
terminal or MCP form before granting tool access. When the form is unavailable,
Hub returns a scoped terminal command for a fresh review. Configuration checks
and workspace lists remain inspection. Setup writes agent launch entries and
hooks without starting application services.

Compose resolution runs the host Docker CLI. Shield asks in all profiles for
\`config check --lenient\` and \`config_check_compose\`. Returning captured
private output with \`process run --show-private\` or \`process_run.show_private\`
also asks in all profiles.

Hub 0.59.0 lets projects suggest development secret grants.
\`hub secret approve GRANT --dry-run\` previews the provider source and destinations.
Explicit \`--project\` and \`--config\` paths must be in approved read roots and
outside protected locations. Shield asks about approval calls without
\`--dry-run\` in every profile. Saving requires a trusted approval host.
The \`hub secrets approve\` alias has the same decisions.
\`hub config check --secrets\` checks the private host grants file without
retrieving credentials.

\`process forget EXECUTION\` previews a blocked execution. With
\`--confirm DIGEST\` it releases leases and references after the operator handles
the listed leftovers. The MCP \`process_forget\` tool uses Hub's confirmation
form. Hub keeps the receipts for audit.

Hub 0.66.0 reports the cleanup error, active worker or attempt, and scheduled
retry through \`operation show\` and \`operation_show\`. Both are allowed in all
profiles. If Hub refuses a release because cleanup is active, inspect the
operation named in the error before retrying. Confirmed CLI release still asks
in every profile.

Pack 0.1.11 scoped the three CLI review rules to approved working directories.
From elsewhere, selecting a project with \`--project\` could fall through to
Loose Allow. The review rules for lenient Compose checks, private run output
and confirmed release now apply from any working directory.

Pack 0.1.13 scoped \`mcp add\` to writable working directories. An explicit
\`--project\` from another directory could fall through to Loose Allow.
\`mcp add\` asks in every profile from any directory. This covers unattended
catalog capture and publication with \`--yes\`, including when \`--start\`
permits startup for discovery.

Ordinary Hub use is allowed. Hub validates its own arguments, selection and
configuration, and asks its user before the effects it confirms, so the pack
does not match every option. It reviews only the forms an agent could use to
escape other command policy or cause loss that cannot be undone.

Restarting one process service (CLI \`process restart\`, MCP \`process_restart\`)
uses its saved launch plan and preserves its port assignments. Supplying a
Compose service selects an owned container after Hub verifies the execution,
target, engine, and container ownership. Both restart forms use the routine
process-change decision. Compose pause and resume use the same decision and
can affect other owners of the generation. An explicit Compose control recipe
must be inside approved read roots and outside protected paths. MCP callers
must supply an absolute recipe path, since Hub resolves relative paths from the
selected checkout. Live member logs and bounded container stats are inspection,
allowed in all profiles for containers owned by the execution.
Checked Compose stop keeps the routine stop decision. \`doctor --execution\`
and MCP \`doctor\` with \`execution\` also use the routine decision because the
incoming recipe supplies the executable lookup for Docker probes. Plain
\`doctor\` keeps its inspection decision. An explicit configuration file for
either replacement check must be inside approved read roots and outside
protected paths. For MCP, use an absolute configuration path so Shield can
verify the file selected for the workspace.
A \`compose_selection\` refusal gives an ordinary stop for the exact execution.
The CLI and MCP recovery calls use the routine stop decision.
Container \`process exec\` uses \`execution\`, \`target\` and \`service\`, with
literal inner argv visible in the request. It retains arbitrary execution's
Allow/Ask/Ask decisions; this pack does not evaluate that inner program through
other packs. Declarative Compose build/restart sequences invoked by configured
\`process run\` retain the configured-target decision. Missing/malformed selectors
are Hub's validation responsibility and keep the operation's decision.

Workspace creation can query and fetch the configured integration branch or
remote default, using the user's Git transport credentials, URL rewrites and
proxy configuration. This retains the ordinary workspace decision in all
profiles. Explicit local revisions avoid fetching; \`--no-fetch\` requests cached
refs. \`--source\` and \`--copy-source\` select registered workspaces. MCP has
matching \`source\`, \`copy_source\` and \`no_fetch\` fields. Transport identity and
credential-helper execution remain host responsibilities. Gate's added status
navigation field is read-only and does not change its pack decisions.

Current applying and preview MCP tools reject dry-run arguments. Use the
separately named preview identity for inspection. Legacy argument rules retain
their reviewed decisions for older installed binaries.

Workspace and configured target commands can dispatch project lifecycle hooks.
Command hooks require approval in an ignored, untracked local Hub configuration.
Hub checks current approval before resuming a saved checkout command.
Removal previews list the exact approved hook commands alongside the confirmed
inventory. The configured lifecycle commands retain their routine decisions.
Invoking the private hook worker directly asks in every profile from any cwd.
The same review applies to shells that load secrets and secret file sync,
including when \`--project\` selects a workspace from another directory.
Plugin inspection reports provider capabilities without reading credentials.

Catalog probes can start a configured stdio server, contact an anonymous
Streamable HTTP endpoint or discover tools through a workspace route. Hub asks
the host user to confirm discovery and shows whether the catalog will be
recorded privately or saved in the workspace's shared configuration.

Hub reads configuration before that review. Shield checks explicitly selected
projects and agent configuration markers against approved read roots and
protected paths. In 0.1.15, unapproved selections also ask in Loose and
Recommended. Use the default project configuration or choose paths in approved
read roots to keep the routine decision. Use absolute paths in MCP calls.

Hub 0.69.0 accepts an agent selector for catalogs of agent-specific stdio
launches. CLI catalog show, probe and import preserve their existing decisions
with \`--agent\`. Hub validates the agent ID. Probe path checks and import path
and personal-scope checks also apply to agent-specific captures. The MCP
\`agent\` argument keeps the existing show and probe decisions.

| Operation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| Inspection: status, workspaces, the task, agents, processes, operations, manager blockers, plugin bindings, logs, URLs, configuration, plugin state, documentation | Allow | Allow | Allow |
| Separately named read-only \`*_preview\` tools, which cannot apply or execute effects | Allow | Allow | Allow |
| Routine operations: task edits, workspaces, configured \`process run\`, process stop, execution-specific \`doctor\`, setup, plugins, manager, agent stop and reports, MCP logins and apps | Allow | Allow | Ask |
| \`process restart\` and \`process_restart\` for a process service or a Compose member referenced by a live execution | Allow | Allow | Ask |
| Lenient Compose configuration checks, private run output, or CLI \`process forget --confirm\` | Ask | Ask | Ask |
| CLI \`process forget EXECUTION\` preview from an approved working directory | Allow | Allow | Allow |
| MCP \`process_forget\` with Hub's confirmation form | Allow | Allow | Ask |
| An explicit run or replacement configuration outside approved read roots, in a protected location, or given as a relative MCP configuration path | Ask | Ask | Ask |
| \`mcp catalog import\` from approved read roots into an approved project | Allow | Allow | Ask |
| A catalog import with \`--scope user\` or an input or project outside approved roots | Ask | Ask | Ask |
| Offline catalog inspection with \`mcp catalog show\` or \`mcp_catalog_show\` | Allow | Allow | Allow |
| Discovery and recording with \`mcp catalog probe\` or \`mcp_catalog_probe\` after Hub confirms with the host user | Allow | Allow | Ask |
| Catalog probe with an explicitly selected project or configuration marker outside approved read roots or in a protected path | Ask | Ask | Ask |
| \`mcp add\` publishes a workspace route and can authorize service startup | Ask | Ask | Ask |
| Full unattended \`setup --yes\` can authorize future workspace publication | Ask | Ask | Ask |
| Unattended \`setup\` or \`mcp setup\` with \`--scope user\` | Ask | Ask | Ask |
| Starting an agent in a workspace checkout: CLI \`agent start\` and MCP \`agent_start\` | Allow | Allow | Allow |
| Arbitrary programs and prompts to running agents: \`process exec\`, \`shell\`, retained \`process shell\`, \`workspace create --shell\`, \`mcp workspace-launch\`, CLI plugin workflows and launch, and \`agent message\` | Allow | Allow | Ask |
| Following an agent: \`agent watch\`, \`agent wait\` and \`agent_wait\` | Allow | Allow | Allow |
| \`plugin_workflow_run\` and \`plugin_workflow_resume\` through Hub's program and argument confirmation | Allow | Allow | Ask |
| \`agent attach\` and \`agent attach --resume-capture\` | Ask | Ask | Ask |
| Direct calls to the private workers \`hook-child\` and \`agent-terminal-owner\`, from any directory | Ask | Ask | Ask |
| App creation with an explicit \`--claude-bin\` | Allow | Allow | Ask |
| \`shell --secrets PROFILE\` and \`config secrets-sync TARGET FILE\` | Ask | Ask | Ask |
| \`secret approve GRANT\` and its plural alias without \`--dry-run\` | Ask | Ask | Ask |
| \`secret approve GRANT --dry-run\` and its plural alias with approved paths | Allow | Allow | Allow |
| \`config check --secrets\` | Allow | Allow | Allow |
| MCP auth setup with \`--yes\` and without \`--dry-run\` | Ask | Ask | Ask |
| Hosted proxy inspection at the default Canonic controller with default trust | Allow | Allow | Allow |
| Hosted proxy access with another controller or private trust root, login changes, connector enrollment and endpoint or route changes | Ask | Ask | Ask |
| MCP \`proxy_login\`, which returns the terminal sign-in command | Allow | Allow | Allow |
| The raw \`hub -- COMMAND\` shortcut and \`workspace create NAME -- COMMAND\` | Ask | Ask | Ask |
| Unknown MCP tools and unrecognized command lines, including \`hub -w WORKSPACE -- COMMAND\` | Allow | Ask | Ask |
| CLI deletion with \`--confirm DIGEST\`, \`--discard-changes\`, \`--forget\` or \`data-reset --confirm\` | Ask | Ask | Deny |
| \`workspace_remove\` with \`discard_changes\` or \`forget\`, through Hub's inventory confirmation | Allow | Allow | Deny |
| A named input file in version control, Shield state, credentials or agent settings, or outside the approved roots | Ask | Ask | Ask |
| A \`task export --output\` file outside the writable roots or in a protected location | Ask | Ask | Ask |

The workflow run and resume tools show the program and arguments and require
the user's acceptance. CLI program execution and agent prompts use the
arbitrary-program decision. For MCP workspace disposal, Hub shows the selected resources
and binds the user's confirmation to that inventory, including discarded files
or forgotten workspace history. Keeping every resource retires the registration
without disposal. CLI confirmation digests skip Hub's interactive review.

Input files are \`--goal-file\`, \`--description-file\`, \`--prompt-file\` and
\`task import --file\`. Hub reads them into its task or a prompt; the checked
locations are \`.git\`, \`.shield\`, \`.aws\`, \`.ssh\`, \`.env\`, \`.mcp.json\`, \`.codex\`
and \`.claude\` in the project, and anything outside the approved roots.

\`task export --output FILE\` writes one task revision to \`FILE\`, and with
\`--overwrite\` replaces an existing file there. Inside the writable roots it is
inspection, allowed in all profiles; \`FILE\` outside them or in a protected
location asks in all profiles. Export without \`--output\`, and the MCP
\`task_export\` tool, return text and write no file.

Task preview selectors and offsets do not change input-file review. Spec Kit
binding previews accept \`inspect\` and \`offset\`. Artifact selectors choose
from the bound context. A continuation page requires the previous digest, and
Hub reads only recognized artifacts under that binding.

\`hub mcp catalog import SERVER --from FILE\` reads a saved \`tools/list\` result and
records it locally for later review. It performs no discovery or permission
grant. Shield checks the source and any explicit agent configuration marker
against approved read roots and protected paths. The caller's current folder
or an explicitly selected project must be in approved write roots. Personal
catalog imports write to the user's Hub configuration and always require review.
The same checks apply when \`--scope\` appears before or after \`import\`. When
Hub accepts it in both places, the last value determines the scope.
The retained import spelling requires a complete \`--from FILE\` option for
Shield to recognize it.

### Explicit client execution and auth confirmation

Hub runs the executable supplied to \`mcp app create --claude-bin\` to check
its version and capabilities before the app review. The override follows
the arbitrary-program decision. CLI \`--dry-run\` and MCP
\`mcp_app_create_preview\` are inspection. They prepare a terminal handoff
without contacting Slack or starting the client. Creation requires the user
to approve the preview and enter a token at the hidden terminal prompt.

Hub can apply credential routing with \`mcp auth setup --yes\`, including
when \`--remove\` restores direct server URLs. Hub requires
terminal review when publication changes hooks or tool approvals. The published 0.1.3
\`auth-setup\` fixture allowed that form in Loose and Recommended. All profiles
now ask before applying it. Omit \`--yes\` for Hub’s terminal review or use
\`--dry-run\` to inspect the routing changes without applying them.

Configured \`process run\` covers named Compose steps, including \`exec_direct\`,
borrowed services, and service settings for readiness and delegated Docker
listeners. Hub 0.65.0 also supports project name prefixes, tmpfs mounts and
read-only root filesystems in the configured Compose model. Hub 0.56.0
accepts explicit Compose configuration for host binds, elevated container
effects and shared resources. An explicit
\`--config\` or MCP \`config\` for \`process run\` must name a file within approved
read roots and outside protected paths. Use an absolute path for MCP.
The earlier \`mcp-config-file\` fixture allowed an outside run configuration
in Loose and Recommended. Both now ask because the selected file can control
those launch effects. Approved run configurations and ordinary configured
startup keep their routine decisions. Arbitrary CLI and MCP \`process exec\`
keep their separate execution decision, including direct Docker fallback.

Project selection, other explicit configuration files, checkout paths, environment
overrides and malformed arguments keep the operation's decision; Hub validates
them. The raw \`--\` forms are matched by risk tokens, which Shield never lets
allow, so they ask even in Loose; \`process exec\` and \`process shell\` are the
equivalent commands with the arbitrary-program decision. The current terminal command is
\`hub shell\`, with the same decisions as retained \`hub process shell\`.

### Credential and hook review from any directory

Pack 0.1.6 scoped its secret shell, secret sync and private hook worker rules
to approved working directories. Calls from elsewhere could reach the
unlisted Loose allowance. These operations now ask in all profiles from any
directory. Use ordinary workspace lifecycle commands for approved project
hooks. Use a plain shell for sessions that require no secret profile.

Hub 0.58.0 supports Doppler CLI login and multiple exact destinations in a
private host grant. The host grant selects the Doppler executable and the
authorized consumers. Configured process runs keep their routine decision.

## Pagination and compatibility

\`process list\`, \`operation list\`, \`manager blocker list\` and
\`plugin binding list\` (and their MCP names \`process_list\`, \`operation_list\`,
\`manager_blocker_list\` and \`plugin_binding_list\`) inspect retained state
without starting work. They are allowed in all profiles.
\`process list --running\` and \`process_list.running\` limit inspection to work
supervised by the current manager. Saved logs accept
\`tail\`, and MCP \`process_logs\` also returns each page as text. Waiting
\`operation_show\` remains inspection. A detached
\`process_run\` with \`wait_ms\` keeps the configured-target decision. Current
collections, logs and bundled documentation use opaque \`cursor\` and \`limit\`
arguments. Hub validates their types, bounds and selection.
Bundled \`docs_*\` tools read embedded pages rather than arbitrary host files.
\`docs_read\` and \`hub docs read\` also accept a line offset and keep the
inspection decision.
Agent Kit publication through setup retains its configuration-change decision;
neither template arguments nor pagination authorize separate execution.

The retirement ledger records local-build evidence from Hub 0.39.0, 0.52.0,
0.55.0 and 0.57.0. Local installations do not count as published feature releases.

| Retained form | Replacement | First verified absence | Release evidence and removal |
| --- | --- | --- | --- |
| CLI \`process shell\` | CLI \`shell\` | Local Hub 0.39.0 | No qualifying published or owner-designated shipped release evidence; removal deferred |
| MCP \`docs_list.offset\`, \`docs_read.start_line\`/\`end_line\` and CLI \`docs read --start-line\` | Opaque \`cursor\` and \`limit\`, or a line offset for \`docs read\` | Local Hub 0.39.0 | No qualifying release evidence; removal deferred |
| Applying MCP tools with \`dry_run\` arguments | Separately named \`*_preview\` tools | Local Hub 0.39.0 | No qualifying release evidence; removal deferred |
| Disposal, retry and wait options on \`workspace_remove_preview\` | Review default cleanup with \`workspace_remove_preview\`; request a selected cleanup with \`workspace_remove\` for exact review and confirmation | Local Hub 0.52.0 | No qualifying release evidence; the older read-only preview remains allowed in all profiles |
| CLI \`mcp catalog SERVER --from FILE\` | CLI \`mcp catalog import SERVER --from FILE\` | Hub 0.55.0 source | No qualifying release evidence; removal deferred |
| MCP \`config_check\` with \`lenient: true\` | MCP \`config_check_compose\` | Local Hub 0.57.0 | No qualifying release evidence; existing Ask decision retained |
| CLI \`task update --work-status\`, \`--reason\` and \`--result\`; \`workspace list --work-status\`; MCP \`task_update\` \`work_status\`, \`reason\` and \`result\`; MCP \`workspace_list\` \`work_status\` | Task progress from steps and checks; no replacement option | Hub 0.75.0 source | No qualifying release evidence; removal deferred, and file checks still parse these options |

Exact permissions and independent fixtures for these forms remain. Remove no
coverage until three subsequent published tool feature releases establish
eligibility and supported versions no longer need it. Current MCP tool names
and retained argument forms are checked separately; no retired MCP tool names
were identified.

## Connection

Server matching accepts exactly the stdio \`hub mcp serve\` launch, as \`hub\` on
PATH, a standard Unix install path or \`~/.local/bin/hub\`. Use \`hub.exe\` on
PATH for Windows stdio. Extra arguments, wrappers and HTTP do not match.
Executable identity and PATH remain host responsibilities.

Generate with \`node scripts/build-hub-pack.mjs\`. Validate with
\`npm test -- --shield /absolute/path/to/shield --hub /absolute/path/to/hub scripts/hub-pack.test.mjs\`.
`;
}

export async function buildHubPack() {
  await mkdir(directory, {recursive: true});
  const pack = hubPack();
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack, null, 2) + '\n');
  for (const [file, cases] of splitCaseFiles(hubCases()))
    await writeFile(new URL(file, directory), JSON.stringify(cases, null, 2) + '\n');
  const rule_ids = pack.rules.filter(rule => rule.conditions.domain === 'argv').map(rule => rule.id);
  const inventory = {schema_version: 1, commands: ['hub', windowsCommand].map(name => ({name, rule_ids}))};
  await writeFile(new URL('commands.json', directory), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide());
  await copyFile(new URL('../LICENSE', import.meta.url), new URL('LICENSE', directory));
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href)
  await buildHubPack();
