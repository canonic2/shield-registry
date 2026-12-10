// Independent expected outcomes for AWS 0.2.4; do not derive them from the policy.
const profiles = ['loose', 'recommended', 'strict'];
const allow = ['allow', 'allow', 'allow'];
const read = ['allow', 'allow', 'ask'];
const unlisted = ['allow', 'ask', 'ask'];
const review = ['ask', 'ask', 'ask'];
const destroy = ['ask', 'ask', 'deny'];
const secret = ['ask', 'deny', 'deny'];
const deny = ['deny', 'deny', 'deny'];

const ro = {read_only_profiles: ['acme-readonly']};
const allowed = {allowed_profiles: ['acme-staging-ro', 'acme-prod-ro']};
const query = ['aws', 'logs', 'get-query-results', '--query-id', 'd3130b06-048f-405b-bab1-dbf8c1a2f16d', '--region', 'eu-central-1'];
const describe = ['aws', 'ec2', 'describe-instances', '--region', 'eu-central-1'];

const matrix = [
  // Read-only profiles: data and configuration reads with a listed --profile.
  ['ro-logs-query-results', ro, [...query, '--profile', 'acme-readonly'], read],
  ['ro-logs-query-results-leading', ro, ['aws', '--profile=acme-readonly', ...query.slice(1)], read],
  ['ro-logs-query-results-abbreviated', ro, [...query, '--prof', 'acme-readonly'], read],
  ['ro-logs-filter', ro, ['aws', 'logs', 'filter-log-events', '--log-group-name', '/acme/web', '--filter-pattern', 'ERROR', '--profile', 'acme-readonly'], read],
  ['ro-logs-start-query', ro, ['aws', 'logs', 'start-query', '--log-group-name', '/acme/web', '--start-time', '1', '--end-time', '2',
    '--query-string', 'fields @message', '--profile', 'acme-readonly'], read],
  ['ro-dynamodb-scan', ro, ['aws', 'dynamodb', 'scan', '--table-name', 'acme', '--profile', 'acme-readonly'], read],
  ['ro-ddb-select', ro, ['aws', 'ddb', 'select', 'acme', '--profile', 'acme-readonly'], read],
  ['ro-athena-results', ro, ['aws', 'athena', 'get-query-results', '--query-execution-id', 'q1', '--profile', 'acme-readonly'], read],
  ['ro-stepfunctions-history', ro, ['aws', 'stepfunctions', 'get-execution-history', '--execution-arn', 'arn:aws:states:eu-central-1:1:execution:a:b', '--profile', 'acme-readonly'], read],
  ['ro-lambda-configuration', ro, ['aws', 'lambda', 'get-function-configuration', '--function-name', 'acme', '--profile', 'acme-readonly'], read],
  ['ro-ecs-task-definition', ro, ['aws', 'ecs', 'describe-task-definition', '--task-definition', 'acme', '--profile', 'acme-readonly'], read],
  ['ro-second-list-entry', {read_only_profiles: ['acme-other', 'acme-readonly']}, [...query, '--profile', 'acme-readonly'], read],
  // Without a listed profile the ordinary decision applies.
  ['ro-no-profile', ro, query, unlisted],
  ['ro-other-profile', ro, [...query, '--profile', 'acme-admin'], unlisted],
  ['ro-mixed-profiles', ro, [...query, '--profile', 'acme-readonly', '--profile', 'acme-admin'], unlisted],
  ['ro-profile-after-separator', ro, [...query, '--', '--profile', 'acme-readonly'], unlisted],
  ['ro-unset', {}, [...query, '--profile', 'acme-readonly'], unlisted],
  // Reads that consume or claim, and other classes, keep their decisions.
  ['ro-sqs-receive', ro, ['aws', 'sqs', 'receive-message', '--queue-url', 'https://sqs.eu-central-1.amazonaws.com/1/acme', '--profile', 'acme-readonly'], unlisted],
  ['ro-activity-task', ro, ['aws', 'stepfunctions', 'get-activity-task', '--activity-arn', 'arn:aws:states:eu-central-1:1:activity:a', '--profile', 'acme-readonly'], unlisted],
  ['ro-qconnect-next', ro, ['aws', 'qconnect', 'get-next-message', '--assistant-id', 'a', '--session-id', 's', '--profile', 'acme-readonly'], unlisted],
  ['ro-secret', ro, ['aws', 'secretsmanager', 'get-secret-value', '--secret-id', 'acme', '--profile', 'acme-readonly'], secret],
  ['ro-delete', ro, ['aws', 'cloudformation', 'delete-stack', '--stack-name', 'acme', '--profile', 'acme-readonly'], destroy],
  ['ro-s3-copy', ro, ['aws', 's3', 'cp', 's3://acme/a.txt', './a.txt', '--profile', 'acme-readonly'], review],
  ['ro-athena-start', ro, ['aws', 'athena', 'start-query-execution', '--query-string', 'SELECT 1', '--profile', 'acme-readonly'], unlisted],
  // Another endpoint or certificate setting sends the request elsewhere.
  ['ro-endpoint', ro, [...query, '--profile', 'acme-readonly', '--endpoint-url', 'https://logs.example.com'], review],
  ['ro-endpoint-leading-abbreviated', ro, ['aws', '--endpoint=https://logs.example.com', ...query.slice(1), '--profile', 'acme-readonly'], review],
  ['ro-no-verify-ssl', ro, [...query, '--profile', 'acme-readonly', '--no-verify-ssl'], review],
  ['ro-ca-bundle', ro, [...query, '--profile', 'acme-readonly', '--ca-bundle', 'other.pem'], review],
  // Gates still decide first.
  ['ro-blocked', {...ro, blocked_profiles: ['acme-readonly']}, [...query, '--profile', 'acme-readonly'], deny],
  ['ro-required-other', {...ro, profile: 'acme-dev'}, [...query, '--profile', 'acme-readonly'], deny],
  ['ro-allowed-unlisted', {...ro, allowed_profiles: ['acme-dev']}, [...query, '--profile', 'acme-readonly'], deny],
  ['ro-allowed-listed', {...ro, allowed_profiles: ['acme-readonly']}, [...query, '--profile', 'acme-readonly'], read],
  ['ro-region-other', {...ro, regions: ['us-east-1']}, [...query, '--profile', 'acme-readonly'], deny],

  // Allowed profiles (issue #90).
  ['allowed-listed', allowed, [...describe, '--profile', 'acme-staging-ro'], allow],
  ['allowed-second', allowed, [...describe, '--profile', 'acme-prod-ro'], allow],
  ['allowed-leading', allowed, ['aws', '--profile', 'acme-prod-ro', ...describe.slice(1)], allow],
  ['allowed-abbreviated', allowed, [...describe, '--pro=acme-staging-ro'], allow],
  ['allowed-caller-identity', allowed, ['aws', 'sts', 'get-caller-identity', '--profile', 'acme-staging-ro'], allow],
  ['allowed-query', allowed, [...query, '--profile', 'acme-staging-ro'], unlisted],
  ['allowed-delete', allowed, ['aws', 'cloudformation', 'delete-stack', '--stack-name', 'acme', '--profile', 'acme-prod-ro'], destroy],
  ['allowed-missing', allowed, describe, deny],
  ['allowed-caller-identity-missing', allowed, ['aws', 'sts', 'get-caller-identity'], deny],
  ['allowed-other', allowed, [...describe, '--profile', 'acme-admin'], deny],
  ['allowed-mixed', allowed, [...describe, '--profile', 'acme-staging-ro', '--profile', 'acme-admin'], deny],
  ['allowed-after-separator', allowed, [...describe, '--', '--profile', 'acme-staging-ro'], deny],
  ['allowed-and-blocked', {...allowed, blocked_profiles: ['acme-prod-ro']}, [...describe, '--profile', 'acme-prod-ro'], deny],
  ['allowed-not-blocked', {...allowed, blocked_profiles: ['acme-prod-ro']}, [...describe, '--profile', 'acme-staging-ro'], allow],
  ['allowed-help', allowed, ['aws', 'logs', 'help'], allow],
  ['allowed-version', allowed, ['aws', '--version'], allow],
  ['allowed-list-profiles', allowed, ['aws', 'configure', 'list-profiles'], allow],
  ['allowed-emulator', {...allowed, local_endpoint: 'http://localhost:4566'}, ['aws', '--endpoint-url', 'http://localhost:4566', 's3', 'mb', 's3://acme-bucket'], allow],
  ['allowed-emulator-remote', {...allowed, local_endpoint: 'http://localhost:4566'}, ['aws', 's3', 'mb', 's3://acme-bucket'], deny],
];

const transport = integration => ({type: 'defaults', pack: 'canonic/aws', integration});
const mcpRow = (name, variables, integration, tool, decisions) => [name, variables, {
  mcp: {hosted: {transport: transport(integration), agents: {codex: 'aws'}, packs: {'canonic/aws': integration}}},
  input: {kind: 'mcp', server: 'hosted', tool, arguments: tool === 'aws___run_script' ? {script: 'print(1)'} : {search_phrase: 'S3'}, original_input: {}},
}, decisions];
const mcp = [
  // hosted-profile binds AWS_MCP_PROXY_PROFILES to the `profile` setting.
  mcpRow('mcp-allowed-bound', {...allowed, profile: 'acme-staging-ro'}, 'hosted-profile', 'aws___run_script', review),
  mcpRow('mcp-allowed-bound-other', {...allowed, profile: 'acme-admin'}, 'hosted-profile', 'aws___run_script', deny),
  mcpRow('mcp-allowed-ambient', allowed, 'hosted', 'aws___run_script', deny),
  mcpRow('mcp-allowed-knowledge', allowed, 'hosted', 'aws___search_documentation', allow),
  mcpRow('mcp-allowed-and-blocked', {...allowed, blocked_profiles: ['acme-staging-ro'], profile: 'acme-staging-ro'}, 'hosted-profile', 'aws___run_script', deny),
];

const cases = [
  ...matrix.flatMap(([name, variables, argv, decisions]) => profiles.map((profile, i) => ({name: `${name}-${profile}`, profile,
    ...(Object.keys(variables).length ? {variables} : {}), argv, expected: decisions[i]}))),
  ...mcp.flatMap(([name, variables, request, decisions]) => profiles.map((profile, i) => ({name: `${name}-${profile}`, profile,
    variables, ...request, expected: decisions[i]}))),
];

export const awsReadOnlyProfileCases = {schema_version: 1, cases};
