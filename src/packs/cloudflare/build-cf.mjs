// Cloudflare 0.1.2 covers the `cf` CLI, which Cloudflare recommends for new
// projects. Its npm package installs two names for one program, `cf` and
// `cloudflare`. Most of its commands are generated from the API schemas, so
// rules follow the command's verb instead of listing products.
// https://developers.cloudflare.com/cf/ and https://developers.cloudflare.com/cf/agents/
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {executableForms} from '../shared/tool-pack.mjs';
import {cfCases} from './cf-cases.mjs';
import {packageName, routes} from './policy.mjs';

export const version = '0.1.2';
export const previous = packDirectory('cloudflare', '0.1.1');
export const directory = packDirectory('cloudflare', version);

const inspect = {loose: 'allow', recommended: 'allow', strict: 'allow'};
const review = {loose: 'ask', recommended: 'ask', strict: 'deny'};
const destroy = {loose: 'ask', recommended: 'deny', strict: 'deny'};
const word = {regex: '[a-z0-9][a-z0-9-]*'};
const verb = {regex: '(?:[a-z0-9]+-)*(?:delete|purge|remove|revoke|terminate|restore)(?:-[a-z0-9]+)*'};
const cfPackage = {regex: 'cf(?:@[A-Za-z0-9][A-Za-z0-9._~^+*-]*)?'};
const leading = {flags: ['--yes', '-y', '--no-install', '--offline', '--silent', '--local', '--dry-run'],
  values: ['--profile', '--zone', '-z', '--mode', '--prefix', '--dir', '-C', '--cache', '--registry'], interleaved: true};
// The longest documented command has three words before its verb; generated
// product groups can nest further.
const depths = [0, 1, 2, 3, 4, 5];
const words = count => Array(count).fill(word);

export async function cfPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.description = pack.description.replace('Wrangler and cloudflared permissions', 'Wrangler, cf and cloudflared permissions');
  const names = {one_of: [...executableForms('cf'), ...executableForms('cloudflare')]};
  const runners = routes.filter(([, prefix]) => prefix.length)
    .map(([name, prefix]) => [{one_of: executableForms(name)}, prefix.map(value => value === packageName ? cfPackage : value)]);
  const add = (id, executable, arguments_, decision, reason) =>
    pack.rules.push({id, conditions: {domain: 'argv', executable, arguments: arguments_}, decision, reason});
  for (const [index, [executable, prefix]] of [[names, []], ...runners].entries()) {
    add(`cf-route-${index}-review`, executable, prefix.length ? {kind: 'prefix', values: prefix, leading} : {kind: 'any'}, review,
      'Review the Cloudflare account, zone and resources this command reads or changes, and any project build, deployment or secret it handles.');
    for (const depth of depths) add(`cf-route-${index}-destroy-${depth}`, executable,
      {kind: 'prefix', values: [...prefix, ...words(depth), verb], leading}, destroy,
      'Review deleting, purging, revoking or restoring the named Cloudflare resource.');
  }
  for (const flag of ['--version', '--help'])
    add(`cf-${flag.slice(2)}`, names, {kind: 'exact', values: [flag]}, inspect, 'Print the installed version or built-in help.');
  for (const depth of depths.slice(1)) {
    const help = [...words(depth), '--help'];
    add(`cf-help-${depth}`, names, {kind: 'sequence', prefix: help, rest: {kind: 'none'}}, inspect, 'Print built-in help for a command.');
  }
  add('cf-command-search', names, {kind: 'prefix', values: ['cli', 'search']}, inspect,
    'Search the installed command list; this runs locally and uses no credentials.');
  return pack;
}

export async function cfInventory() {
  const [pack, inventory] = [await cfPack(), JSON.parse(await readFile(new URL('commands.json', previous)))];
  inventory.commands.push({name: 'cf', rule_ids: []}, {name: 'cloudflare', rule_ids: []});
  for (const rule of pack.rules) if (rule.id.startsWith('cf-')) for (const command of inventory.commands)
    if (rule.conditions.executable.one_of.includes(command.name)) command.rule_ids.push(rule.id);
  return inventory;
}

const guide = `# Cloudflare permissions ${version}

Requires Shield \`>=0.53.0, <1.0.0\`.

This version covers Cloudflare's \`cf\` CLI. The npm package \`cf\` installs the
same program under two names, \`cf\` and \`cloudflare\`.

| Command | Loose | Recommended | Strict |
| --- | --- | --- | --- |
| \`cf --version\`, \`cf --help\` and \`cf PRODUCT COMMAND --help\` | Allow | Allow | Allow |
| \`cf cli search "TASK"\`, a local search of the command list | Allow | Allow | Allow |
| Commands that delete, purge, remove, revoke, terminate or restore, such as \`cf dns records delete\` | Ask | Deny | Deny |
| Every other command, including reads, \`cf dev\`, \`cf deploy\` and secrets | Ask | Ask | Deny |

Reads ask because they return account data. The same decisions apply through
\`npx cf\`, \`npm exec cf\`, \`pnpm cf\`, \`yarn cf\`, \`bunx cf\` and their \`exec\` and
\`dlx\` forms, with or without a version, except that help and version ask there:
a package runner can download and run the package first.

\`--force\`, \`--dry-run\` and \`--local\` don't relax a decision.

## If \`cf\` is the Cloud Foundry CLI

Cloud Foundry's CLI is also named \`cf\`, and Shield can't tell which one is
installed. With this pack, Cloud Foundry commands get the decisions in the table:
\`cf push\` and \`cf apps\` ask, and \`cf delete\` and \`cf delete-space\` ask in Loose
and are denied in Recommended. If you use both tools, run Cloudflare's as
\`cloudflare\` and add a project rule for the \`cf\` commands you want to allow.
Shield suggests this pack when it finds \`wrangler\`, \`cloudflared\` or
\`cloudflare\`, and not for \`cf\` alone.

Wrangler and cloudflared decisions follow [0.1.1](../0.1.1/README.md).

Generate with \`npm run build:pack -- cloudflare\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/cloudflare-cf.test.mjs\`.
`;

export const casesFile = async () => `cases-${(await caseFileNames(previous)).length + 1}.json`;

export async function build() {
  await mkdir(directory, {recursive: true});
  for (const name of ['LICENSE', ...await caseFileNames(previous)]) await copyFile(new URL(name, previous), new URL(name, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(await cfPack()) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify(await cfInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), directory), JSON.stringify(cfCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
