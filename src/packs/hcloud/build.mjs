import {copyFile, mkdir, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {splitCaseFiles} from '../../validation/fixture-files.mjs';
import {hcloudVersion, hcloudRevision} from './inventory.mjs';
import {engine, version, codeVariables, hcloudPack, hcloudInventory} from './policy.mjs';
import {hcloudCases} from './cases.mjs';

export const directory = new URL(`../../../packs/canonic/hcloud/${version}/`, import.meta.url);

export function guide() {
  return `# Hetzner Cloud CLI permissions ${version}

Reviewed against [hetznercloud/cli](https://github.com/hetznercloud/cli) ${hcloudVersion}
(commit \`${hcloudRevision}\`) and the [Hetzner Cloud documentation](https://docs.hetzner.cloud/).
Requires Shield \`${engine}\`. Installing this pack installs policy, not \`hcloud\`
or Hetzner Cloud credentials.

| Operation | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| Built-in help, subcommand \`--help\`/\`-h\` and \`hcloud version\` | Allow | Allow | Allow |
| Read-only \`list\`, \`describe\`, \`server ip\`, \`metrics\`, \`network list-members\`, \`storage-box folders\` and \`zone export-zonefile\` | Allow | Allow | Allow |
| Local \`context active\`, \`context list\`, \`config list\` and \`config get\` (without \`--allow-sensitive\`) | Allow | Allow | Allow |
| Resource creation, updates, power/network/firewall/volume attachments, labels, protection, \`context use\`/\`unset\`/\`rename\`, \`config set\`/\`add\`/\`remove\`/\`unset\` and \`completion\` | Ask | Ask | Ask |
| Resource deletion, \`server rebuild\`, \`server screenshot\`, \`storage-box rollback-snapshot\`, \`context delete\` and raw \`hcloud api\` | Ask | Ask | Deny |
| Global \`--config\`, \`--endpoint\`, \`--hetzner-endpoint\`, \`--debug\` and \`--debug-file\` overrides | Ask | Ask | Deny |
| \`--allow-sensitive\`, \`context create\`, \`server ssh\`, \`server request-console\`, \`server reset-password\`, \`server enable-rescue\`, \`server vnc-port-forward\`, \`inference token create\` and Storage Box \`reset-password\` | Deny | Deny | Deny |
| File-reading/writing flags targeting paths outside approved roots or protected folders | Deny | Deny | Deny |
| Unclassified \`hcloud\` subcommands, unrecognized options and MCP requests | Ask | Ask | Ask |

## Read-only inspection

Read-only queries for all Hetzner Cloud and Hetzner API resources (\`server\`,
\`image\`, \`firewall\`, \`network\`, \`ssh-key\`, \`location\`, \`datacenter\`,
\`server-type\`, \`primary-ip\`, \`floating-ip\`, \`volume\`, \`load-balancer\`,
\`load-balancer-type\`, \`certificate\`, \`placement-group\`, \`iso\`, \`all\`,
\`storage-box\`, \`storage-box-type\`, \`zone\`, \`zone rrset\` and \`inference\`),
including their Cobra plural aliases, output flags (\`-o json\`, \`-o yaml\`,
\`-o columns=...\`, \`-o noheader\`), label selectors (\`-l\`/\`--selector\`),
sorting (\`-s\`/\`--sort\`) and harmless global flags (\`--context\`, \`--quiet\`,
\`--no-experimental-warnings\`, \`--http-timeout\`, \`--poll-interval\`), are
allowed in every profile.

Unrecognized flags, missing operands or extra operands on read-only commands
fail the option grammar and fall back to Ask.

## Credential exposure and interactive remote access

The pack denies commands that store, print or expose credentials or open
interactive remote access:

- \`--allow-sensitive\` on \`context list\`, \`config list\` or \`config get\` prints
  stored API tokens in plaintext.
- \`context create\` prompts interactively for a token or copies \`HCLOUD_TOKEN\`
  into local configuration (\`cli.toml\`).
- \`server reset-password\`, \`server request-console\`, \`server enable-rescue\`
  and \`inference token create\` print a root password, VNC password or secret API
  key to stdout.
- \`storage-box reset-password\` and \`storage-box subaccount reset-password\`
  accept plaintext credentials in CLI \`--password\` arguments.
- \`server ssh\` spawns the local \`ssh\` client with arbitrary passthrough options
  and remote commands (\`SetInterspersed(false)\` passes flags after \`<server>\`
  to \`ssh\`, so \`hcloud server ssh <server> --help\` stays denied).
- \`server vnc-port-forward\` opens an unauthenticated local TCP port forwarded
  to the server's VNC console.

Note that \`server create\` (when no \`--ssh-key\` or \`default-ssh-keys\` is
configured) and \`server rebuild\` (on a password-created server) can also print
a root password; both stay behind explicit review.

## Local file flags

Preconditions check every \`hcloud\` flag that reads or writes local files
against Shield's approved read or write roots, excluding protected paths
(\`.shield\`, \`.git\`, \`.aws\`, \`.ssh\`, \`.env\`, \`.mcp.json\`, \`.codex\`,
\`.claude\`):

- \`--user-data-from-file\` (\`server create\`, \`server rebuild\`),
  \`--rules-file\` (\`firewall create\`, \`firewall replace-rules\`),
  \`--public-key-from-file\` (\`ssh-key create\`), \`--primary-nameservers-file\`
  (\`zone create\`, \`zone change-primary-nameservers\`) and \`--zonefile\`
  (\`zone create\`, \`zone import-zonefile\`) must read inside approved read roots
  or \`-\` for stdin.
- \`--cert-file\` and \`--key-file\` (\`certificate create\`) and \`--records-file\`
  (\`zone\` and \`zone rrset\` record commands) must read inside approved read
  roots.
- \`--ssh-key\` on \`server create\` looks up an existing Hetzner SSH key by ID or
  name and falls back to \`os.ReadFile\` to match a local public key by
  fingerprint. Simple key names/IDs (including comma-separated lists without
  paths or leading dots) and single public key files inside approved read roots
  pass to the \`server create\` Ask; paths outside approved roots, protected
  paths and comma-smuggled paths are denied.
- \`-o\`/\`--output\` on \`server screenshot\` must write inside approved write
  roots or \`-\` for stdout.

Passing these checks keeps each mutating command's Ask (or Strict Deny); failing
a path check denies the call in every profile.

## Optional context settings

- \`allowed_contexts\`: optional list of context names. When set, every
  API-calling \`hcloud\` command must explicitly name one with \`--context\`.
  Local help, \`version\`, \`context list\` and \`context active\` remain available.
  Leave unset when authenticating through \`HCLOUD_TOKEN\` without \`--context\`.
- \`blocked_contexts\`: optional list of context names that agents must never
  use. When set, commands must name a non-blocked context with \`--context\`. A
  context listed in both \`allowed_contexts\` and \`blocked_contexts\` stays
  blocked.

## Environment variables and wrappers

Literal shell assignments to these \`hcloud\` environment variables require
review in every profile:

${codeVariables.map(({name, reason}) => `- \`${name}\` — ${reason}`).join('\n')}

Ordinary non-sensitive shell environment assignments (such as \`env FOO=bar hcloud firewall list\`)
are unwrapped by Shield and decided by this pack. Secret-injection wrappers such
as \`op run ... -- hcloud ...\` remain governed by the \`canonic/1password\` pack;
this pack declares no \`op\` rules and does not widen what \`op run\` allows.

## Codex executable prefixes

Shield publishes the Codex executable prefix \`["hcloud"]\` when it publishes
native rules for this pack in an explicit-policy project. Codex passes matching
\`hcloud\` invocations to Shield instead of prompting separately, and this pack's
rules decide every call.

## Validation

Canonical sources are \`src/packs/hcloud/inventory.mjs\` and
\`src/packs/hcloud/policy.mjs\`. Independent fixtures live in
\`src/packs/hcloud/cases.mjs\`.

Regenerate with \`npm run build:pack -- hcloud\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/hcloud-pack.test.mjs\`.
`;
}

export async function buildHcloudPack() {
  await mkdir(directory, {recursive: true});
  const pack = hcloudPack();
  for (const [file, document] of [
    ['pack.yml', pack],
    ['commands.json', hcloudInventory(pack)],
    ...splitCaseFiles(hcloudCases()),
  ]) {
    await writeFile(new URL(file, directory), JSON.stringify(document, null, 2) + '\n');
  }
  await writeFile(new URL('README.md', directory), guide());
  await copyFile(new URL('../../../LICENSE', import.meta.url), new URL('LICENSE', directory));
}

if (isMain(import.meta.url)) await buildHcloudPack();
