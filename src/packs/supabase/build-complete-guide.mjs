// Supabase 0.2.2: 0.2.1 with a complete guide. 0.2.1's guide deferred to
// releases that were withdrawn, so this one states the whole policy. The pack
// changes only its version; rules, settings and fixtures are 0.2.1's.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.2.2';
export const previous = packDirectory('supabase', '0.2.1');
export const directory = packDirectory('supabase', version);

export function guide(pack) {
  return `# Supabase permissions ${version}

Reviewed against [Supabase CLI v3.3.0](https://github.com/supabase/cli/tree/v3.3.0/apps/cli/src)
and the [hosted MCP tool catalog](https://supabase.com/docs/guides/ai-tools/mcp#available-tools)
in November 2026. The [MCP tool definitions](https://github.com/supabase/mcp/tree/03afe8e7a021b13d1611c8b7dc77e1144fa044da/packages/mcp-server-supabase/src/tools)
also cover the legacy \`get_logs\` operation. Requires Shield \`${pack.engines.shield}\`.

| Operation | Decision |
| --- | --- |
| CLI version and standalone help for any command, MCP documentation search and project API URL | Allow |
| CLI \`projects list\` and \`orgs list\` from approved readable roots with ordinary display options | Allow |
| MCP table, extension, migration, advisor, branch, function, storage and notebook metadata, type generation and publishable keys | Allow |
| CLI \`migration new <slug>\` with default configuration and verified writes inside the checkout | Allow |
| \`db lint --db-url\` on an operator-reviewed local development endpoint | Allow |
| MCP SQL execution on an opted-in, project-scoped read-only connection | Allow |
| Recognized CLI database queries, resets, pushes, dumps, migration changes, function serving and deployments, and other reviewed write operations | Ask |
| Local stack lifecycle, status, function/test creation, type generation and project inspection | Ask |
| Database test runs, project linking/pulling, config conversion/pull, generated keys/JWTs, reports, snippets and experimental compute | Ask |
| Unlisted CLI forms and explicit workdirs on account listings | Ask |
| Other MCP SQL execution, migration application, function deployment, notebook execution, billing confirmations and remote changes | Ask |
| MCP logs, stored function or notebook contents, account requests and unknown tools | Ask |
| CLI credential commands, project and function deletion, branch deletion, disabling or pausing branches | Deny |
| Explicit hosted database reset/push and migration rollback/history changes, security administration, backups, stack destroy/prune | Deny |
| MCP secret collection, branch deletion or reset, project pausing and notebook deletion | Deny |

## Connect MCP

Use Supabase's [connection setup](https://supabase.com/docs/guides/ai-tools/mcp)
to configure a hosted server and complete OAuth. For example:

\`https://mcp.supabase.com/mcp?project_ref=abcdefghijklmnopqrst&read_only=true\`

Use your project's 20-letter ref for project scoping. Shield matches the official
HTTPS endpoint with an optional \`project_ref\`, \`read_only\` and \`features\`
parameter, each appearing at most once, in any order. When using features,
provide a comma-separated list of group names. Adding the pack enables policy
for matching connections regardless of their alias. The account-wide endpoint
uses the same tool decisions, including review for account tools and arbitrary
SQL. Local connections match \`http://localhost:54321/mcp\` or
\`http://127.0.0.1:54321/mcp\` and use the same decisions. The local service and
port ownership are trusted host inputs. Custom local ports, self-hosted
servers, stdio wrappers and URLs with \`skip_elicitations\` fall back to the
host's permissions. Supabase's server controls the exposed tools and inserts
the configured project ref into scoped metadata calls. Use \`read_only=true\` to
run queries with Supabase's read-only Postgres user.

### Allow SQL on a reviewed connection

Configure a managed Shield MCP connection with the official hosted URL, a
project ref and \`read_only=true\`. In the pack's \`read_only_sql\` setting, add
one entry per connection. Separate the Shield connection ID from its exact
configured URL with one space.

\`project-data https://mcp.supabase.com/mcp?project_ref=abcdefghijklmnopqrst&read_only=true&features=database\`

The setting is off by default. Shield matches the connection ID and URL
together. The URL can omit \`features\` or set it to \`database\`. A changed URL
requires a new matching entry. Host aliases discovered outside a managed
connection and local MCP endpoints use the ordinary SQL decisions. This setting
allows \`execute_sql\` requests to reach the selected server. Supabase and
Postgres enforce database permissions for the submitted SQL.

## Database tests

\`supabase test db\` asks, because it executes database code. Shield doesn't
verify local databases, so there is no setting that allows it. When updating
from 0.2.0 or earlier, remove \`test_db_container\` from the local pack
configuration.

## Lint a reviewed local database

From the checkout root, verify that the loopback port reaches the intended
development database, then opt in with its exact URL, without a password or
connection parameters:

\`shield pack configure canonic/supabase --local --set lint_db_url=postgresql://127.0.0.1:54322/postgres\`

\`supabase db lint --db-url postgresql://127.0.0.1:54322/postgres --schema public --level warning\`

Use a literal IPv4 loopback URL with an explicit port and database. The URL
may include a username. Recheck port ownership if it changes or is forwarded.
Linting can load the \`plpgsql_check\` extension. The pack allows the exact
reviewed URL, literal schemas and the documented severity flags. Indirect
target selection (including \`--local\`) and other URLs ask.

## CLI effect coverage

The help rule accepts \`--help\` or \`-h\` with any command path, including
commands absent from the policy inventory. For example, run
\`supabase db push --help\`. Other options and arguments such as URLs or file
paths use the command's ordinary policy.

The policy inventories local stack start/stop/status and experimental stack
operations, initialization, migration creation and history, type generation,
database inspection and queries, schema changes, hosted projects and branches,
functions, storage, configuration, tests, account operations, credentials and
security administration. Fixtures cover both current \`--remote\` selection
and retained \`--linked\`, \`--db-url\` and \`--project-ref\` spellings.

\`supabase migration new <slug>\` allows one name starting with an ASCII letter
or digit, followed by ASCII letters, digits, underscores or hyphens. Shield
checks where the CLI would write \`supabase/migrations/<timestamp>_<slug>.sql\`.
Directory and profile overrides, linked output files and unverified
destinations ask. Other local lifecycle and file-generation commands ask
because their configuration can select implicit files, containers and ports.
An explicitly local reset or push asks. An explicit hosted target on
reset/push or rollback/history-changing migration commands is denied. A linked
project can contain production data, and local data also requires review before
deletion. Commands whose targets come from configuration ask. The pack does
not infer disposability from the word local.

The retained compatibility forms have no removal date. Their absence and three
subsequent published feature releases must be established before retirement.
New operations ask until their effects are inventoried.

CLI review covers commands that select a project or database through local
configuration, write implicit paths, export data, or expose credentials.
The CLI's selected account and API origin also depend on trusted installation
and configuration. The rules cover direct invocations of \`supabase\` and its
standard Unix install paths. Package runners and shell redirects use their own
policies.

${executablePrefixGuide(pack.codex_executable_prefixes.map(([executable]) => executable))}

## Updating

This release changes only this guide; rules, settings and fixtures are those
of 0.2.1. Supabase 0.1.2 to 0.2.0 relied on Shield capabilities that Shield
0.88.0 removed and were withdrawn.

Regenerate with \`npm run build:pack -- supabase\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs\`.
`;
}

export async function release() {
  const pack = {...JSON.parse(await readFile(new URL('pack.yml', previous))), version};
  const cases = (await caseDocuments(previous)).map((document, index) => [caseFileName(index), document]);
  return {pack, cases, guide: guide(pack)};
}

if (isMain(import.meta.url)) await writeRelease(directory, previous, await release());
