// AWS 0.4.0: settings for changes, `ask` by default, and for reading records
// and logs. The verb rules already sort operations by effect. Same-rank rules
// resolve to the stricter one, so each Allow keeps the form of the review it
// replaces and every exception (access, secrets, exposure) still wins.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {regex, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';
import {globalFlags, globalValues, operations} from './policy.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('aws', '0.3.0');
export const version = '0.4.0';
export const directory = packDirectory('aws', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];

const changes = ['verb-change', 'cloudformation-deploy', 's3-mb-website', 'ddb-put'];
// Other data reads consume messages or commonly show credentials.
const reads = ['data-dynamodb', 'data-logs', 'data-cloudtrail', 'data-athena', 'data-stepfunctions', 'data-redshift-data',
  'data-timestream-query', 'data-guardduty', 'data-securityhub', 'ddb-select', 'execute-logs'];
export const changedRules = [...changes, 's3-cp-sync', ...reads];
export const changedGates = [];
export const removedRules = [];

const elsewhere = String.raw`(?:/|~|(?:.*/)?\.\.(?:/|$)|(?:.*/)?\.(?:git|shield|ssh|aws|env|mcp\.json|codex|claude)(?:/|$))`;
const outsideFile = regex(`(?s)(?:.*[=,])?fileb?://${elsewhere}.*`);
const outsidePath = regex(`(?s)${elsewhere}.*`);
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const regexOf = rule => new RegExp(`^(?:${rule.conditions.arguments.values[1].regex})$`);

function build() {
  const rules = structuredClone(old.rules);
  const {executable, arguments: {leading}} = structuredClone(findEntry(rules, 'verb-change').conditions);
  reviewWhen(rules, 'resource_changes', [...changes, 's3-cp-sync']);
  reviewWhen(rules, 'data_reads', reads);
  const allowed = (id, setting, reason) => ({id: `${id}-allowed`, when: allows(setting), decision: 'allow', reason,
    conditions: structuredClone(findEntry(rules, id).conditions)});
  const added = [
    ...changes.map(id => allowed(id, 'resource_changes', 'Create or change remote resources.')),
    ...reads.map(id => allowed(id, 'data_reads', 'Read records, results or logs.')),
  ];
  // `start-query` is also a change verb, so its Allow has to be more specific.
  findEntry(added, 'execute-logs-allowed').conditions.arguments = {kind: 'options', leading, prefix: ['logs', 'start-query'], flags: globalFlags, values: globalValues,
    operands: true, unknown_options: 'skip', long_abbreviations: true, forbid: ['--endpoint-url', '--no-verify-ssl', '--ca-bundle']};
  // A project that lists read-only profiles allows reads with those only.
  const listed = {setting: 'read_only_profiles', set: true};
  for (const id of reads) {
    findEntry(added, `${id}-allowed`).when.push({...listed, set: false});
    added.push({...structuredClone(findEntry(old.rules, id)), id: `${id}-other-profile`, when: [listed]});
  }
  // Buying is not part of changing resources.
  const verbs = findEntry(added, 'verb-change-allowed').conditions.arguments.values;
  if (!verbs[1].regex.includes('|purchase|')) throw Error('The change verbs no longer list purchase');
  verbs[1] = regex(verbs[1].regex.replace('|purchase|', '|'));
  const review = (id, values, reason) => ({id, decision: 'ask', reason,
    conditions: {domain: 'argv', executable, arguments: {kind: 'prefix', leading, values}}});
  added.push(
    review('protection-stop', [{one_of: ['cloudtrail', 'configservice', 'guardduty', 'securityhub', 'inspector2', 'macie2', 'accessanalyzer', 'kms']},
      regex('(?:stop|disable|suspend|pause)-[a-z0-9-]+')], 'Turn off logging, monitoring or an encryption key.'),
    review('activity-task', ['stepfunctions', 'get-activity-task'], 'Claim the task that this returns.'),
    {id: 's3-copy-allowed', when: allows('resource_changes'), decision: 'allow', reason: 'Copy project files to and from S3.',
      conditions: {domain: 'argv', executable, arguments: {kind: 'options', leading, prefix: ['s3', {one_of: ['cp', 'sync']}],
        flags: [...globalFlags, '--delete'], values: [...globalValues, '--acl', '--grants'], operands: true, unknown_options: 'skip', long_abbreviations: true,
        forbid: ['--delete', '--acl', '--grants', '--endpoint-url', '--no-verify-ssl', '--ca-bundle']},
      cwd: {within: {root: 'write'}}}, ...wordCheck({values: globalValues, words: writable})});

  // A gate that asks would override a refusal, so refused operations pass it.
  const verb = regexOf(findEntry(old.rules, 'verb-change'));
  const refused = Object.entries(operations.secret).map(([service, names]) => [service, names.filter(name => verb.test(name))]).filter(([, names]) => names.length);
  const refusal = {kind: 'prefix', leading, values: [{one_of: refused.map(([service]) => service)}, {one_of: [...new Set(refused.flatMap(([, names]) => names))]}]};
  const gate = (id, source, requirement, message) => ({id, when: allows('resource_changes'), reason: 'Send only project files.',
    conditions: structuredClone(findEntry(rules, source).conditions), requires_any: [{arguments: requirement}, {arguments: refusal}], on_unmet: {decision: 'ask', message}});
  const eachNot = match => ({kind: 'sequence', prefix: [], rest: {kind: 'each', min: 0, max: 256, match: {not: match}}});
  const file = name => ({name, match: {not: outsidePath}, repeat: 'last'});
  const paths = {kind: 'options', prefix: [], flags: globalFlags, values: [...globalValues, file('--body'), file('--template-file')],
    operands: true, unknown_options: 'skip', long_abbreviations: true};
  const gates = [['verb-change', 'change'], ['cloudformation-deploy', 'deploy']].flatMap(([source, name]) => [
    gate(`${name}-file-parameter`, source, eachNot(outsideFile), 'Pass a project-relative file, such as file://input.json.'),
    gate(`${name}-file-path`, source, paths, 'Name a project-relative file.')]);
  return {rules: [...rules, ...added], preconditions: [...old.preconditions, ...gates], addedRules: added.map(({id}) => id), addedGates: gates.map(({id}) => id)};
}
const built = build();
export const {addedRules, addedGates} = built;
export const addedCapabilities = ['requirements-v1', 'argument-paths-v1', 'access-paths-v1', 'location-v1'];

export async function buildPack() {
  return structuredClone({...old, version, settings: {...old.settings, ...settings},
    capabilities: [...new Set([...old.capabilities, ...addedCapabilities])], rules: built.rules, preconditions: built.preconditions});
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  index.commands[0].rule_ids.push(...addedRules);
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/aws ${version}

Requires Shield \`>=0.87.0, <1.0.0\`. Adds two settings to
[0.3.0](../0.3.0/README.md). The profile, region, endpoint and MCP rules are
unchanged.

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | Operations that create, change, start or stop resources, \`cloudformation deploy\`, \`s3 mb\`, \`ddb put\`, and \`s3 cp\` and \`s3 sync\` in either direction |
| \`data_reads\` | \`allow\` | DynamoDB items, CloudWatch logs, CloudTrail events, Athena, Redshift and Timestream results, Step Functions history, GuardDuty and Security Hub findings |

With \`resource_changes: allow\`, a CloudFormation deploy can still replace or
delete resources and create roles when its template says so. Shield does not
read templates.

## Asks with any setting

- Deleting or terminating resources, \`s3 rm\`, \`s3 mv\` and \`s3 sync --delete\`;
- IAM, policies, grants, sharing, and \`s3 cp\` with \`--acl\` or \`--grants\`;
- purchases, and turning off CloudTrail, GuardDuty and similar protection;
- running code or commands, such as \`lambda invoke\` and \`ssm send-command\`;
- reads that commonly show secrets or consume a message, such as
  \`lambda get-function-configuration\` and \`sqs receive-message\`. A profile in
  \`read_only_profiles\` still allows most of them;
- files outside the approved folders, protected files, and custom endpoints.

Commands that return secrets or credentials stay refused.

If \`read_only_profiles\` is set, \`data_reads\` applies to those profiles only.
Reading with another profile asks, as before.

Regenerate with \`npm run build:pack -- aws\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
