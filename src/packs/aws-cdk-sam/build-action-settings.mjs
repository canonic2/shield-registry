// AWS CDK and SAM 0.3.0: allow local work, and let the settings it shares with
// AWS decide about deploying and about reading logs. Each Allow names its
// subcommand, because an unknown one can change real infrastructure.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry, retainedCases, reviewWhen} from '../shared/action-settings.mjs';
import {outsideValue, regex, wordCheck, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {remoteSettings} from '../shared/remote-settings.mjs';
import {actionSettingCases as cases, nowAllowed} from './action-setting-cases.mjs';

export {cases, nowAllowed};
export const previous = packDirectory('aws-cdk-sam', '0.2.0');
export const version = '0.3.0';
export const directory = packDirectory('aws-cdk-sam', version);
export const settings = {resource_changes: remoteSettings.resource_changes, data_reads: remoteSettings.data_reads};
export const askByDefault = ['resource_changes'];

const local = ['cdk-acknowledge', 'cdk-ack', 'cdk-context', 'cdk-diff', 'cdk-docs', 'cdk-doc', 'cdk-doctor', 'cdk-drift', 'cdk-flags',
  'cdk-init', 'cdk-list', 'cdk-ls', 'cdk-metadata', 'cdk-migrate', 'cdk-notices', 'cdk-synthesize', 'cdk-synth',
  'sam-build', 'sam-init', 'sam-list', 'sam-list-endpoints', 'sam-list-resources', 'sam-list-stack-outputs', 'sam-local-generate-event',
  'sam-local-invoke', 'sam-local-start-api', 'sam-local-start-lambda', 'sam-docs', 'sam-pipeline-init', 'sam-validate'];
const changes = ['cdk-deploy', 'cdk-import', 'cdk-publish-assets', 'cdk-refactor', 'cdk-rollback', 'cdk-watch',
  'sam-deploy', 'sam-package', 'sam-publish', 'sam-sync'];
const reads = ['sam-logs', 'sam-traces'];
export const removedRules = local;
export const changedRules = [...changes, ...reads];
export const changedGates = [];
const old = JSON.parse(await readFile(new URL('pack.yml', previous)));

const allow = (id, reason, extra = {}, checked = true) => {
  const {conditions} = structuredClone(findEntry(old.rules, id));
  conditions.cwd = {within: {root: 'write'}};
  return {id: `${id}-allowed`, ...extra, decision: 'allow', reason, conditions, ...(checked ? wordCheck({words: writable, short_clusters: false}) : {})};
};
const added = [
  ...local.map(id => allow(id, 'Build, check or run the project locally.')),
  ...changes.map(id => allow(id, 'Deploy or change remote resources.', {when: allows('resource_changes')})),
  // A log group name looks like an absolute path.
  ...reads.map(id => allow(id, 'Read logs and traces.', {when: allows('data_reads')}, false)),
];
const eachNot = match => ({kind: 'sequence', prefix: [], rest: {kind: 'each', min: 0, max: 256, match: {not: match}}});
const gate = (id, name, args, requirement, reason, message) => ({id, reason,
  conditions: {domain: 'argv', executable: structuredClone(findEntry(old.rules, `${name}-unclassified`).conditions.executable), arguments: args},
  requires_any: [{arguments: requirement}], on_unmet: {decision: 'ask', message}});
// A gate that asks would override a refusal, so gates name the commands they check.
const reviewed = name => {
  const words = [...local, ...changes, ...reads].filter(id => id.startsWith(`${name}-`)).map(id => findEntry(old.rules, id).conditions.arguments.values[0]);
  return {kind: 'prefix', leading: findEntry(old.rules, `${name}-deploy`).conditions.arguments.leading, values: [{one_of: [...new Set(words)]}]};
};
const command = id => structuredClone(findEntry(old.rules, id).conditions.arguments);
const gates = [
  ...['cdk', 'sam'].map(name => gate(`${name}-outside-value`, name, reviewed(name), eachNot(outsideValue), 'Use project files.', 'Name files inside the project, with a relative path.')),
  gate('cdk-app-command', 'cdk', reviewed('cdk'), eachNot(regex(String.raw`(?s)(?:--app=|-a).*\s.*|-r.+|--(?:role-arn|build)(?:=.*)?|-r|--require-approval=never`)),
    'Run the app that cdk.json declares.', 'This runs another command, uses another role or skips the approval of access changes.'),
  gate('cdk-app-value', 'cdk', reviewed('cdk'), {kind: 'options', prefix: [], flags: [], operands: true, unknown_options: 'skip', short_clusters: false,
    values: [...['--app', '-a'].map(name => ({name, match: {not: regex(String.raw`(?s).*\s.*`)}, repeat: 'last'})), {name: '--require-approval', match: {not: 'never'}, repeat: 'last'}]},
    'Run the app that cdk.json declares.', 'This runs another command or skips the approval of access changes.'),
  gate('sam-role', 'sam', reviewed('sam'), eachNot(regex('--role-arn(?:=.*)?')), 'Deploy with the current role.', 'This deploys with another role.'),
  gate('sam-init-template', 'sam', command('sam-init'), eachNot(regex('(?s)--location(?:=.*)?|-l.*')), 'Use the built-in templates.', 'This copies a template from elsewhere.'),
  ...['sam-local-start-api', 'sam-local-start-lambda'].map(id => gate(`${id}-host`, 'sam', command(id), {kind: 'options', prefix: [], flags: [], operands: true, unknown_options: 'skip',
    values: [{name: '--host', match: {one_of: ['127.0.0.1', 'localhost', '::1']}, repeat: 'last'}]}, 'Listen on this computer.', 'This accepts connections from the network.')),
  ...reads.map(id => gate(`${id}-follow`, 'sam', command(id), eachNot(regex('--tail|-t')), 'Read logs once.', 'Following logs does not end on its own.')),
];
export const addedRules = added.map(({id}) => id);
export const addedGates = gates.map(({id}) => id);
export const addedCapabilities = ['requirements-v1', 'argument-paths-v1', 'access-paths-v1', 'location-v1', 'preconditions-v1', 'negated-selectors-v1', 'regex-v1', 'unknown-options-v1'];

export async function buildPack() {
  const pack = structuredClone(old);
  Object.assign(pack, {version, settings: structuredClone(settings), capabilities: [...new Set([...pack.capabilities, 'settings-v1', ...addedCapabilities])]});
  reviewWhen(pack.rules, 'resource_changes', changes);
  reviewWhen(pack.rules, 'data_reads', reads);
  pack.rules = [...pack.rules.filter(({id}) => !removedRules.includes(id)), ...structuredClone(added)];
  pack.preconditions = [...pack.preconditions ?? [], ...structuredClone(gates)];
  return pack;
}
export async function commandIndex() {
  const index = JSON.parse(await readFile(new URL('commands.json', previous)));
  for (const entry of index.commands)
    entry.rule_ids = [...entry.rule_ids.filter(id => !removedRules.includes(id)), ...addedRules.filter(id => id.startsWith(`${entry.name}-`))];
  return `${JSON.stringify(index, null, 2)}\n`;
}
export const caseFiles = async () => [...await retainedCases(previous, nowAllowed), cases].map((document, index) => [caseFileName(index), document]);
export const guide = () => `# canonic/aws-cdk-sam ${version}

Requires Shield \`>=0.87.0, <1.0.0\`.

## Allowed by default

Local work runs in the approved write folders without asking: \`cdk synth\`,
\`cdk diff\`, \`cdk ls\`, \`cdk init\`, \`sam build\`, \`sam validate\`,
\`sam local invoke\` and \`sam local start-api\`. These run the project's own
code, and some read your AWS account.

## Settings

The AWS pack has the same settings, so one answer covers both.

| Setting | Default | Covers |
| --- | --- | --- |
| \`resource_changes\` | \`ask\` | \`cdk deploy\`, \`import\`, \`publish-assets\`, \`refactor\`, \`rollback\` and \`watch\`; \`sam deploy\`, \`package\`, \`publish\` and \`sync\` |
| \`data_reads\` | \`allow\` | \`sam logs\` and \`sam traces\` |

With \`resource_changes: allow\`, a deploy can still replace or delete resources
when the app says so. Shield does not read templates.

## Asks with any setting

- \`cdk bootstrap\` and \`sam pipeline bootstrap\`, which create roles;
- \`--require-approval never\`, \`--role-arn\`, \`cdk --build\`, and \`--app\` with a
  command;
- \`sam remote\`, \`sam init --location\`, following logs, and a local API that
  listens on the network;
- files outside the approved folders, protected files, and unknown commands.

\`cdk destroy\`, \`cdk gc\`, \`cdk orphan\` and \`sam delete\` stay refused.

Regenerate with \`npm run build:pack -- aws-cdk-sam\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/aws-cdk-sam/aws-cdk-sam-action-settings.test.mjs\`.
`;
export const buildRelease = async () => writeRelease(directory, previous, {pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide()});

if (isMain(import.meta.url)) await buildRelease();
