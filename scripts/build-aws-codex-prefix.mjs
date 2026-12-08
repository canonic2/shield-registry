// AWS 0.2.2 publishes Codex prefixes `aws SERVICE` for every AWS CLI service, so
// Codex stops asking for network access on the AWS CLI commands Shield allows,
// such as `aws sts get-caller-identity --profile acme-read-only`.
//
// A Codex prefix is literal, and AWS reads are matched by pattern (`verb-inspect`
// allows `describe-*`, `list-*`, `get-*` and similar operations in any
// service), so no narrower prefix covers them. Shield exports a prefix only
// from a rule whose literal executable and argument prefix it starts with, and
// a prefix needs a word after the executable, so `aws` alone can't be exported.
// Each `service-help-codex-host-N` is a copy of `service-help` that matches
// `aws SERVICE help` with SERVICE as a literal `one_of` of one group of the
// services in `scripts/aws-cli-services.mjs` (see `groupSize`);
// it allows only where `service-help` already allows, so no decision changes,
// and it exports `aws SERVICE`.
//
// The prefixes are on by default. `codex_host_aws_cli: disabled` turns them off
// and keeps Codex's sandbox approval. Shield still decides each full command,
// and every precondition (required and blocked profiles, regions, the local
// emulator) still applies. In Codex, Shield refuses a covered command it would
// ask about instead of letting Codex prompt, with a one-time approval route.
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { services } from './aws-cli-services.mjs';
import { awsCodexPrefixCases } from './aws-codex-prefix-cases.mjs';
import { packDirectory } from './build-selector-compaction.mjs';
import { caseFileNames } from './fixture-files.mjs';

export const version = '0.2.2';
export const previous = packDirectory('aws', '0.2.1');
export const destination = packDirectory('aws', version);
export const sourceId = 'service-help';
// Shield 0.79 refuses a Codex prefix position with 64 alternatives ("prefix
// tokens are nonempty printable text") and accepts 32; the limit is
// undocumented. So each copy lists one group of at most 32 services.
export const groupSize = 32;
export const serviceGroups = Array.from({length: Math.ceil(services.length / groupSize)},
  (_, index) => services.slice(index * groupSize, (index + 1) * groupSize));
export const copyIds = serviceGroups.map((_, index) => `service-help-codex-host-${index + 1}`);
export const variable = 'codex_host_aws_cli';
export const disabled = 'disabled';

export const setting = {
  type: 'choice',
  values: [disabled],
  description: 'Keep Codex sandbox approval for AWS CLI commands. Unset, Codex runs the AWS commands Shield allows outside its sandbox.',
  setup: {
    question: 'Keep Codex sandbox approval for AWS CLI commands Shield allows?',
    unset: 'Let Codex run them outside its sandbox',
  },
};

export const when = [{var: variable, set: false}];

const sourceArguments = {kind: 'sequence', prefix: [{regex: '[a-z0-9][a-z0-9-]*'}, 'help'], rest: {kind: 'none'}};

export async function awsCodexPrefixPack() {
  const old = JSON.parse(await readFile(new URL('pack.yml', previous)));
  const pack = structuredClone(old);
  pack.version = version;
  if (!pack.capabilities.includes('agent-outputs-v1')) pack.capabilities.push('agent-outputs-v1');
  if (pack.variables[variable]) throw Error(`${variable} exists`);
  pack.variables = {...pack.variables, [variable]: setting};
  const source = pack.rules.find(rule => rule.id === sourceId);
  if (!source || source.when || source.agents) throw Error(`${sourceId} changed`);
  if (JSON.stringify(source.conditions.arguments) !== JSON.stringify(sourceArguments)) throw Error(`${sourceId} arguments changed`);
  serviceGroups.forEach((group, index) => {
    const copy = structuredClone(source);
    copy.id = copyIds[index];
    // `aws SERVICE help` for the group's services, with SERVICE as the literal argument prefix.
    copy.conditions.arguments = {kind: 'sequence', prefix: [{one_of: group}], rest: {kind: 'each', match: 'help', min: 1, max: 1}};
    pack.rules.push({...copy, when, agents: {codex: {prefixes: [[source.conditions.executable.one_of, group]]}}});
  });
  return pack;
}

export async function awsCodexPrefixInventory() {
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const command of inventory.commands) if (command.rule_ids.includes(sourceId)) command.rule_ids.push(...copyIds);
  return inventory;
}

export async function casesFile() {
  return `cases-${(await caseFileNames(previous)).length + 1}.json`;
}

export const guide = `# canonic/aws ${version}

Requires Shield \`>=0.73.0, <1.0.0\`.

Codex's sandbox blocks the network, so Codex asked for access again on AWS CLI
commands Shield had already allowed, such as
\`aws sts get-caller-identity --profile acme-read-only\`. This release publishes
the Codex prefixes \`aws SERVICE\` by default, for each of the ${services.length} AWS CLI v2
services, so Codex runs the AWS commands Shield allows outside its sandbox
without asking.

The prefixes cover \`aws\`, \`/bin/aws\`, \`/usr/bin/aws\`, \`/usr/local/bin/aws\` and
\`/opt/homebrew/bin/aws\`. AWS reads are matched by pattern (\`describe-*\`,
\`list-*\`, \`get-*\` and similar operations in any service), which a literal
prefix can't express, so each prefix ends at the service. A prefix matches the
command's first words: put \`--profile\`, \`--region\` and other global options
after the service, as in \`aws ecs describe-services --cluster api --profile
acme-read-only\`. With a global option before the service, Codex still asks for
network access.

Shield still decides each full command, and no decision changes. The required
and blocked profiles, allowed regions and local emulator settings still apply:
with \`profile\` set, \`aws sts get-caller-identity --profile acme-prod\` is still
denied. In Codex, a command a prefix covers can't be asked about: the AWS
commands Shield asks about, such as \`aws s3 rm\`, are refused instead, and the
agent can request a one-time approval.

To keep Codex's sandbox approval for AWS commands, turn the prefixes off:

\`\`\`sh
shield pack configure canonic/aws --set ${variable}=${disabled}
\`\`\`

Review the host access Shield proposes, then restart Codex after the Codex rules
file changes.

See [0.2.1](../0.2.1/README.md) for other decisions.

Generate with \`node scripts/build-aws-codex-prefix.mjs\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/aws-codex-prefix.test.mjs\`.
`;

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const retained = await caseFileNames(previous);
  await mkdir(destination, {recursive: true});
  for (const name of ['LICENSE', ...retained]) await copyFile(new URL(name, previous), new URL(name, destination));
  await writeFile(new URL('pack.yml', destination), JSON.stringify(await awsCodexPrefixPack()) + '\n');
  await writeFile(new URL('commands.json', destination), JSON.stringify(await awsCodexPrefixInventory(), null, 2) + '\n');
  await writeFile(new URL(await casesFile(), destination), JSON.stringify(awsCodexPrefixCases, null, 2) + '\n');
  await writeFile(new URL('README.md', destination), guide);
}
