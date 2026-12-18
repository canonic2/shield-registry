// Docker 0.3.2: 0.3.1 with a complete guide. 0.3.1's guide deferred to
// releases that were withdrawn, so this one states the whole policy. The pack
// changes only its version; rules, settings and fixtures are 0.3.1's.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executablePrefixGuide} from '../shared/build-codex-executable-prefixes.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';

export const version = '0.3.2';
export const previous = packDirectory('docker', '0.3.1');
export const directory = packDirectory('docker', version);

export function guide(pack) {
  return `# Docker permissions ${version}

Reviewed against Docker 29.9.2 with Buildx and Compose v2: the \`docker\` and
standalone \`docker-compose\` executables. Requires Shield \`${pack.engines.shield}\`.

Containers are the sandbox. Running, building and managing local containers,
images, networks and volumes is allowed. The pack asks about the forms that
break out of that isolation or reach beyond the project.

| Operation | Decision |
| --- | --- |
| Version, help and inspection: \`ps\`, \`images\`, \`inspect\`, \`logs\`, \`stats\`, \`events\`, \`system df\`, listings | Allow |
| \`run\`, \`create\` and \`exec\` with named or anonymous volumes; start, stop, remove, tag, pull, commit, networks, \`volume create\`, image and build-cache pruning | Allow |
| \`build\`, \`buildx build\`, \`bake\` from the project, keeping the result locally | Allow |
| \`cp\`, \`save\`, \`load\`, \`import\` and \`export\` with project files | Allow |
| Compose applications: \`compose\` and \`docker-compose\` commands with project compose files | Allow |
| \`logout\`, \`buildx create\` and \`buildx use\` | Ask |
| Host bind mounts, \`--volumes-from\`, volume drivers and driver options, host namespaces, \`--security-opt\` other than \`no-new-privileges\` | Ask |
| Files outside the project or in protected folders, build outputs, extra contexts, cache exports, entitlements, \`--secret\` and \`--ssh\` | Ask |
| Compose \`cp\`, \`-v\`/\`--volumes\` and \`-o\`/\`--output\` | Ask |
| Global options, plugins such as \`debug\`, \`scout\` and \`mcp\`, and unlisted commands | Ask |
| \`--privileged\`, \`--cap-add\`, \`--device\`, \`--device-cgroup-rule\`, \`--use-api-socket\` and the Docker socket | Ask |
| Publication: \`push\`, \`--push\`, Compose \`push\`/\`publish\`, manifests, imagetools and trust signing | Ask |
| \`login\`, context changes, plugin installation and Swarm services, stacks, secrets and configs | Ask |
| Volume removal and pruning containers, networks or the whole system | Ask |

## Containers and volumes

\`-v\`/\`--volume\` passes when it names a volume (\`acme-data:/data\`, optionally
with a mode) or an anonymous volume (\`/data\`). \`--mount\` passes with
\`type=volume\` or \`type=tmpfs\` fields only. Every occurrence must pass. A host
path in either asks: \`.:/app\`, \`./src:/src\`, \`/etc:/x\`, \`~/.ssh:/x\`, a drive
letter, \`type=bind\` or \`volume-opt\`. The same applies to \`volume create\`
driver options, which can bind a host directory into a named volume.
\`--network\`, \`--pid\`, \`--ipc\`, \`--uts\`, \`--userns\` and \`--cgroupns\` with
\`host\` ask; other values, such as \`container:acme-web\`, pass.

Options after the image belong to the container's command and are not read as
Docker options. The host-control, credential, publication and Compose scans
are conservative. They check every token, including option names before \`=\`
and short flags inside clusters, so the same text in a container's command
line also asks, \`--privileged=false\` is treated as \`--privileged\`, and
Compose \`rm -v\` asks like \`down -v\`.

\`--env-file\`, \`--label-file\` and \`--cidfile\`, build \`-f\`, \`--iidfile\`,
\`--metadata-file\` and the context, and the files of \`cp\`, \`save\`, \`load\`,
\`import\` and \`export\` must be in approved paths, away from \`.git\`, \`.shield\`,
\`.aws\`, \`.ssh\`, \`.env\`, \`.docker\`, \`.mcp.json\`, \`.codex\` and \`.claude\`.
URL build contexts pass; a \`-\` context read from standard input asks.

## Compose and Bake files

Compose and Bake files are project code: they can mount host folders, add
privileges or push, and the pack does not read them. Their location, and
\`--env-file\` and \`--project-directory\`, must be in approved paths. Add a
project rule to review each Compose or Bake run.

## Daemon selection

Global options such as \`-H\`, \`--context\`, \`--config\`, \`--tls*\` and \`-D\`
ask, as they can select another daemon or client configuration.

The optional \`docker_contexts\` setting lists contexts agents may select, such
as the context a workspace manager pins for the project's services:

\`\`\`sh
shield pack configure canonic/docker --set 'docker_contexts=["desktop-linux"]'
\`\`\`

A command may then start with one \`--context NAME\` or \`--context=NAME\` naming
a listed context, and it decides exactly as it would without one: inspection
is allowed and bind mounts ask. Other contexts, \`-c\`, a repeated
\`--context\` and every other global option keep asking. A listed context is
trusted like the default daemon, so list only contexts whose daemon you would
let agents use. Without the setting, every \`--context\` form asks.

\`DOCKER_HOST\`, \`DOCKER_CONTEXT\` and \`DOCKER_CONFIG\` in the environment, and
the current \`docker context use\` selection, are host responsibilities;
changing the context through the pack asks.

## Trust commands on a selected daemon

For a dedicated development daemon, optionally list contexts in
\`docker_trusted_exec_contexts\` as well as \`docker_contexts\`:

\`\`\`sh
shield pack configure canonic/docker --set 'docker_contexts=["desktop-linux"]' --set 'docker_trusted_exec_contexts=["desktop-linux"]'
\`\`\`

\`docker --context NAME exec\` and \`docker --context=NAME container exec\` then
use Shield's execution trust when the context is in both lists: programs Shield
doesn't recognize and shell scripts are allowed, in every container on that
daemon, including future containers, along with the code and child processes
they run and the files, credentials and network resources those containers can
reach. Context selection is by name, so keep the Docker client configuration
and the daemon selected by that name under operator control.

Explicit Ask and Deny decisions still apply to the program and child commands
Shield can inspect, and env-file paths are still checked. Implicit, repeated
and unselected contexts, host overrides and privileged exec keep their
restrictions. Reads inside containers follow ordinary rules for the launched
program; Shield doesn't query Docker or verify container mounts. The setting
is unset by default.

## Docker version in Codex

Codex's sandbox can prevent \`docker version\` from reaching the Docker daemon.
To let Codex inspect the daemon you have configured, enable this setting for
the project:

\`\`\`sh
shield pack configure canonic/docker --set codex_host_docker_version=enabled
\`\`\`

Restart Codex after confirming the change. The prefix covers \`docker version\`
with any supported output format, including
\`docker version --format '{{.Server.Os}}'\`. Keep Go templates quoted so the shell
passes them as literal arguments. Shield reviews extra arguments that select a
different daemon, TLS files or Docker client configuration. The grant trusts
the daemon selected by your Docker environment and current configuration.

${executablePrefixGuide(pack.codex_executable_prefixes.map(([executable]) => executable))}

## Updating

This release changes only this guide; rules, settings and fixtures are those
of 0.3.1. Earlier Docker releases relied on Shield capabilities that Shield
0.88.0 removed and were withdrawn. When updating from one of them, keep the
context settings.

Regenerate with \`npm run build:pack -- docker\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/shared/shield-088-compatibility.test.mjs\`.
`;
}

export async function release() {
  const pack = {...JSON.parse(await readFile(new URL('pack.yml', previous))), version};
  const cases = (await caseDocuments(previous)).map((document, index) => [caseFileName(index), document]);
  return {pack, cases, guide: guide(pack)};
}

if (isMain(import.meta.url)) await writeRelease(directory, previous, await release());
