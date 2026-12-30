import {shell} from '../shared/allow-by-default.mjs';

const tasks = ['aws', 'ecs', 'describe-tasks', '--cluster', 'app', '--tasks', 'example'];
const definition = ['aws', 'ecs', 'describe-task-definition', '--task-definition', 'app:42'];
const location = ['--profile', 'dev', '--region', 'us-east-1'];
const deployment = '{Tasks:tasks[].{Arn:taskArn,Definition:taskDefinitionArn,Started:startedAt,Stopped:stoppedAt,Status:lastStatus,Containers:containers[].{Name:name,Image:image,Digest:imageDigest}},Failures:failures}';
const status = 'tasks[].{Arn:taskArn,Status:lastStatus}';
const image = 'taskDefinition.containerDefinitions[].image';
const read = [...tasks, '--query', status];
const rows = [
  ['deployment', [...tasks, 'second', ...location, '--query', deployment], 'allow'],
  ['status', [...tasks, ...location, '--query', status], 'allow'],
  ['image', [...definition, ...location, '--query', image], 'allow'],
  ['indexed', [...tasks, '--query=tasks[0].containers[1].imageDigest', '--output', 'text'], 'allow'],
  ['timings', [...tasks, '--query', 'tasks[].{Start: createdAt, Desired: desiredStatus, Health: healthStatus, Stop: stopCode, Reason: stoppedReason}'], 'allow'],
  ['container', [...tasks, '--query', 'tasks[].containers[].{Code:exitCode,Status:lastStatus,Reason:reason}'], 'allow'],
  ['failures', [...tasks, '--query', 'failures'], 'allow'],
  ['leading', ['aws', ...location, ...definition.slice(1), '--query', 'taskDefinition.family', '--no-cli-pager'], 'allow'],
  ['revision', [...definition, '--query', 'taskDefinition.{Arn:taskDefinitionArn,Rev:revision,Status:status,CPU:cpu,Memory:memory}'], 'allow'],
  ['resources', [...definition, '--query', 'taskDefinition.containerDefinitions[].{Name:name,CPU:cpu,Memory:memory}'], 'allow'],
  ['full-tasks', tasks, 'ask'],
  ['full-definition', definition, 'ask'],
  ['debug', [...read, '--debug'], 'ask'],
  ['debug-leading', ['aws', '--debug', ...read.slice(1)], 'ask'],
  ['debug-definition', [...definition, '--debug', '--query', image], 'ask'],
  ['duplicate', [...read, '--query', 'tasks[]'], 'ask'],
  ['duplicate-safe', [...read, '--query=tasks[].taskArn'], 'ask'],
  ['override', [...read, '--endpoint-url', 'https://example.com'], 'ask'],
  ['tls', [...read, '--no-verify-ssl'], 'ask'],
  ['input', [...read, '--cli-input-json', 'file://input.json'], 'ask'],
  ['file', [...tasks, '--query', 'file://query.txt'], 'ask'],
  ['target-file', [...read, 'file://data'], 'ask'],
  ['unknown', [...read, '--future'], 'ask'],
  ['ask', read, 'ask', {data_reads: 'ask'}],
  ['listed', [...read, '--profile', 'dev'], 'allow', {read_only_profiles: ['dev']}],
  ['unlisted', [...read, '--profile', 'other'], 'ask', {read_only_profiles: ['dev']}],
  ['missing', read, 'ask', {read_only_profiles: ['dev']}],
  ['region', [...read, '--region', 'us-east-1'], 'deny', {regions: ['us-west-2']}],
  ['blocked', [...read, '--profile', 'prod'], 'deny', {blocked_profiles: ['prod']}],
  ...['tasks[]', 'tasks[0]', 'tasks[].containers[]', 'tasks[].overrides', 'tasks[].{Arn:taskArn,Data:overrides}',
    'tasks[].{Image:containers[].{Name:name,Env:environment}}', 'tasks[].*', 'tasks[*].taskArn', 'tasks[].{Task:@}',
    'tasks[].taskArn || tasks', 'tasks[].taskArn | @', '{Tasks:tasks[].taskArn,Failures:tasks}', 'taskDefinition.family']
    .map((query, i) => ['task-review-' + i, [...tasks, '--query', query], 'ask']),
  ...['taskDefinition', 'taskDefinition.*', 'taskDefinition.containerDefinitions[0]', '@', 'tasks[].taskArn',
    ...['environment', 'environmentFiles', 'secrets', 'command', 'entryPoint', 'logConfiguration', 'unknown']
      .map(field => 'taskDefinition.containerDefinitions[].' + field)]
    .map((query, i) => ['definition-review-' + i, [...definition, '--query', query], 'ask']),
];

export const cases = {schema_version: 2, cases: rows.flatMap(([name, argv, expected, settings]) => {
  const source = argv.map(word => /[{}[\] *@|]/.test(word) ? "'" + word + "'" : word).join(' ');
  const common = {expected, ...(settings && {settings})};
  return [{name: 'ecs-' + name, argv, ...common}, {name: 'ecs-shell-' + name, ...shell(source), ...common}];
})};
