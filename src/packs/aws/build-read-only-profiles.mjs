// AWS 0.2.4: an allowed-profile list (issue #90) and read-only profiles whose
// account data and configuration reads need no approval outside Strict.
import {copyFile, mkdir, readFile, writeFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {caseFileNames} from '../../validation/fixture-files.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {awsReadOnlyProfileCases} from './read-only-profile-cases.mjs';

export const version = '0.2.4';
export const previous = packDirectory('aws', '0.2.3');
export const directory = packDirectory('aws', version);

const profileName = {regex: '[A-Za-z0-9][A-Za-z0-9_.@+-]*'};
const profileList = {type: 'list', items: {type: 'string', match: profileName, max_length: 128}, max_items: 32};

export const variables = {
  allowed_profiles: {...profileList,
    description: 'The only AWS profiles agents may use. CLI commands that reach an account must name one with --profile; bound MCP API calls require a single reviewed connector profile from this list. A profile also in blocked_profiles stays blocked.',
    setup: {question: 'Allow only specific AWS profiles?', unset: 'Any profile', value: 'Only these profiles',
      placeholder: 'acme-staging-readonly, acme-production-readonly', ask_when: [{var: 'profile', set: false}]}},
  read_only_profiles: {...profileList,
    description: 'AWS profiles whose account data and configuration agents may read without approval outside Strict: logs, query results, table items, findings and resource configuration. The command must name the profile with --profile and use AWS\'s own endpoint. Changes, secrets, downloads, execution and reads that consume messages keep their decisions. AWS IAM, not this setting, decides what the profile can do.',
    setup: {question: 'Let agents read account data with specific read-only AWS profiles?', unset: 'Ask before reading account data',
      value: 'Allow reads with these profiles', placeholder: 'acme-staging-readonly'}},
};

// Data and exposure reads with no side effect. receive-message hides the
// messages it returns, get-activity-task claims a task and get-next-message
// advances a session, so those keep their review.
export const consuming = {'data-sqs': ['receive-message'], 'data-stepfunctions': ['get-activity-task'], 'data-qconnect': ['get-next-message']};
const readSource = id => /^(?:data|exposure)-/.test(id) || id === 'ddb-select' || id === 'execute-logs';
const transport = ['--endpoint-url', '--no-verify-ssl', '--ca-bundle'];
const reason = 'Read account data or configuration with a profile this project lists as read-only.';

const withProfile = values => values.map(value => value === '--profile'
  ? {name: '--profile', match: {var: 'read_only_profiles'}} : value);

function readRule(source) {
  let [service, operations] = source.conditions.arguments.values;
  const ops = typeof operations === 'string' ? [operations] : operations.one_of;
  const kept = ops.filter(op => !(consuming[source.id] ?? []).includes(op));
  if (!kept.length) return [];
  operations = kept.length === 1 ? kept[0] : {one_of: kept};
  const {leading} = source.conditions.arguments;
  return [{id: `read-only-${source.id}`, when: [{var: 'read_only_profiles', set: true}],
    conditions: {...source.conditions, arguments: {kind: 'options',
      leading: {...leading, values: withProfile(leading.values)},
      prefix: [service, operations], flags: leading.flags, values: withProfile(leading.values),
      operands: true, unknown_options: 'skip', long_abbreviations: true,
      require_all: ['--profile'], forbid: transport}},
    decision: {loose: 'allow', recommended: 'allow', strict: source.decision.strict}, reason}];
}

const swap = (object, from, to) => JSON.parse(JSON.stringify(object).replaceAll(from, to));

export async function awsReadOnlyProfilesPack() {
  const pack = JSON.parse(await readFile(new URL('pack.yml', previous)));
  pack.version = version;
  pack.description = 'AWS CLI inspection, data, change, deletion and access classes, with optional required, allowed, blocked and read-only profiles, allowed regions and a local emulator endpoint.';
  pack.variables = {...pack.variables, ...variables};
  const find = id => pack.preconditions.find(gate => gate.id === id);
  const allowedGate = id => {
    const gate = swap(find(id.replace('allowed', 'blocked')), '{"not":{"var":"blocked_profiles"}}', '{"var":"allowed_profiles"}');
    return swap({...gate, id}, '"var":"blocked_profiles"', '"var":"allowed_profiles"');
  };
  const cliMessage = {decision: 'deny', message: 'Agent aws commands must name one of these AWS profiles with --profile: {{allowed_profiles}}.',
    alternatives: ['Add --profile with one of: {{allowed_profiles}}.']};
  const single = {...swap(find('mcp-single-profile'), '"var":"blocked_profiles"', '"var":"allowed_profiles"'), id: 'mcp-single-allowed-profile',
    on_unmet: {decision: 'deny', message: 'An allowed-profile restriction requires one explicit reviewed connector profile; ambient or multi-profile connections are unsupported.'}};
  const mcpAllowed = {...allowedGate('mcp-allowed-profiles'),
    on_unmet: {decision: 'deny', message: 'AWS MCP API calls must use one of these connector profiles: {{allowed_profiles}}.'}};
  pack.preconditions.push(
    {...allowedGate('allowed-profiles'), on_unmet: cliMessage},
    {...allowedGate('allowed-profiles-with-emulator'), on_unmet: cliMessage},
    single, mcpAllowed);
  pack.rules.push(...pack.rules.filter(rule => readSource(rule.id)).flatMap(readRule));
  return pack;
}

const guide = `# canonic/aws ${version}

Requires Shield \`>=0.79.0, <1.0.0\`. Builds on [0.2.3](../0.2.3/README.md)
and keeps its policy, fixtures and Codex executable prefix.

## Allowed profiles

\`allowed_profiles\` lists the only AWS profiles agents may use. AWS CLI commands
that reach an account must name one with \`--profile\`. A missing, unlisted or
repeated mixed profile is denied. Help, \`--version\`, \`configure list-profiles\`
and commands for the configured \`local_endpoint\` stay available. Bound MCP API
calls need one reviewed connector profile from the list. A profile listed in
both \`allowed_profiles\` and \`blocked_profiles\` stays blocked. Passing the check
keeps each command's ordinary decision.

## Read-only profiles

\`read_only_profiles\` lists profiles whose account data and configuration
agents may read without approval in Loose and Recommended. These include log
events, Logs Insights queries and their results, Athena and CloudTrail query
results, DynamoDB reads, findings, and configuration such as Lambda function
settings and ECS task definitions. Strict still asks.

The command must name a listed profile with \`--profile\`. A profile from
\`AWS_PROFILE\` or the default profile does not count. A command with
\`--endpoint-url\`, \`--ca-bundle\` or \`--no-verify-ssl\` keeps its ordinary
decision. Reads that change state keep their review: \`sqs receive-message\`,
\`stepfunctions get-activity-task\` and \`qconnect get-next-message\`. So do
changes, secrets, downloads, execution and access changes.

The setting records that the project lets agents read what the profile can
see. It cannot make a profile read-only: AWS IAM decides that. List only
profiles whose credentials are limited to reads. To also stop agents using
any other profile, list them in \`allowed_profiles\` too.

Regenerate with \`npm run build:pack -- aws\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-read-only-profiles.test.mjs\`.
`;

export async function build() {
  const fixtures = await caseFileNames(previous);
  const pack = await awsReadOnlyProfilesPack();
  const inventory = JSON.parse(await readFile(new URL('commands.json', previous)));
  inventory.commands.find(command => command.name === 'aws').rule_ids.push(
    ...pack.rules.filter(rule => rule.id.startsWith('read-only-')).map(rule => rule.id));
  await mkdir(directory, {recursive: true});
  for (const file of ['LICENSE', ...fixtures])
    await copyFile(new URL(file, previous), new URL(file, directory));
  await writeFile(new URL('pack.yml', directory), JSON.stringify(pack) + '\n');
  await writeFile(new URL('commands.json', directory), JSON.stringify(inventory, null, 2) + '\n');
  await writeFile(new URL(`cases-${fixtures.length + 1}.json`, directory), JSON.stringify(awsReadOnlyProfileCases, null, 2) + '\n');
  await writeFile(new URL('README.md', directory), guide);
}

if (isMain(import.meta.url)) await build();
