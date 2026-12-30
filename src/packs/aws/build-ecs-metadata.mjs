// AWS 0.4.2, #156. Recognize a closed subset of literal JMESPath.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, findEntry} from '../shared/action-settings.mjs';
import {regex} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases} from './ecs-metadata-cases.mjs';

export const previous = packDirectory('aws', '0.4.1');
export const version = '0.4.2';
export const directory = packDirectory('aws', version);
const read = async file => JSON.parse(await readFile(new URL(file, previous)));

// Every value in a multi-select hash must itself be a known projection.
// Names to the left of ':' are output labels, never input expressions.
const label = '[A-Za-z_][A-Za-z0-9_]* *: *';
const item = '\\[[0-9]*\\]\\.';
function projection(fields) {
  const value = '(?:' + fields + ')';
  const pair = label + value;
  return '(?:' + value + '|\\{ *' + pair + '(?: *, *' + pair + ')* *\\})';
}

const containers = 'containers' + item + projection('name|image|imageDigest|lastStatus|exitCode|reason');
const tasks = 'tasks' + item + projection(
  'taskArn|taskDefinitionArn|lastStatus|desiredStatus|healthStatus|createdAt|startedAt|stoppedAt|stopCode|stoppedReason|' + containers);
const definitions = 'containerDefinitions' + item + projection('name|image|cpu|memory');
const queries = {
  'describe-tasks': '(?:failures|' + tasks + '|\\{ *' + label + tasks + '(?: *, *' + label + 'failures)? *\\})',
  'describe-task-definition': 'taskDefinition\\.' + projection('taskDefinitionArn|family|revision|status|cpu|memory|' + definitions),
};

function metadataRule(executable, operation, query) {
  const tasks = operation === 'describe-tasks';
  // Allow IDs, names and ARNs. Exclude file:// parameters, option-like
  // values and extra switches, especially --debug and a second --query.
  const identifier = regex('[A-Za-z0-9_][A-Za-z0-9_.:-]*(?:/[A-Za-z0-9_.:-]+)*');
  const option = (name, match = identifier) => ({name, match, repeat: 'forbid'});
  const flags = ['--no-cli-pager'];
  const globals = [option('--profile'), option('--region'), option('--output', regex('json|text|table|yaml|yaml-stream'))];
  const target = tasks ? '--tasks' : '--task-definition';
  return {
    id: 'ecs-' + operation + '-metadata', decision: 'allow',
    when: [...allows('data_reads'), {setting: 'read_only_profiles', set: false}],
    conditions: {domain: 'argv', executable, arguments: {
      kind: 'options', leading: {flags, values: globals}, prefix: ['ecs', operation],
      flags, values: [...globals, option('--query', regex(query)), option(target), ...(tasks ? [option('--cluster')] : [])],
      require_all: ['--query', target], operands: tasks ? {match: identifier, max: 99} : false,
    }},
    reason: 'Read selected ECS task metadata without returning full task configuration.',
  };
}

export async function buildPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  const {executable} = findEntry(pack.rules, 'exposure-ecs').conditions;
  for (const [operation, query] of Object.entries(queries)) pack.rules.push(metadataRule(executable, operation, query));
  return pack;
}

export async function commandIndex() {
  const index = await read('commands.json');
  index.commands.find(command => command.name === 'aws').rule_ids.push(...Object.keys(queries).map(op => 'ecs-' + op + '-metadata'));
  return JSON.stringify(index, null, 2) + '\n';
}

export const caseFiles = async () => [...await caseDocuments(previous), cases]
  .map((document, index) => [caseFileName(index), document]);

export const guide = `# canonic/aws ${version}

To check a deployment without reading the full task configuration, select
metadata with a literal query.

\`\`\`sh
aws ecs describe-tasks --cluster app --tasks example --query 'tasks[].{Arn:taskArn,Status:lastStatus}'
aws ecs describe-task-definition --task-definition app:3 --query 'taskDefinition.containerDefinitions[].image'
\`\`\`

These reads follow \`data_reads\` (default \`allow\`). The pack recognizes task
identifiers, status and timing fields, failures, and selected container
fields such as image digests. It also recognizes task definition names,
revisions, status, CPU, memory and container names and images. Select a
field or a set of named fields after \`[]\` or a numeric index.

Whole tasks, environment values, wildcards, unrecognized expressions and
\`--debug\` still require review by default. Profile and region restrictions
apply. If you set \`read_only_profiles\`, the existing broader permission
for those profiles still applies. See [0.4.1](../0.4.1/README.md).

Regenerate with \`npm run build:pack -- aws\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-ecs-metadata.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide,
});
