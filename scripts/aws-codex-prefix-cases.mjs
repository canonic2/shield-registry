// Independent expected decisions for AWS 0.2.2. The release publishes the Codex
// prefixes `aws SERVICE` unless `codex_host_aws_cli` is `disabled`; a prefix changes only
// where Codex runs a command, never Shield's decision. Rows with decisions are
// published fixtures; rows without are compared with 0.2.1 in the test.
const everywhere = ['allow', 'allow', 'allow'];
const deny = ['deny', 'deny', 'deny'];
const readOnly = {profile: 'acme-read-only'};
const optedOut = {codex_host_aws_cli: 'disabled'};

// [name, aws arguments, decisions in loose/recommended/strict or null, the rule
// that must apply or null (then the copy may not apply), variables]
export const rows = [
  // The exporting copy matches only `aws SERVICE help`, and only without the opt-out.
  // 15 copies list the sorted services 32 at a time.
  ['service-help', ['ecs', 'help'], everywhere, 'service-help-codex-host-5', {}],
  ['service-help-first', ['abuse-signal', 'help'], everywhere, 'service-help-codex-host-1', {}],
  ['service-help-renamed', ['s3api', 'help'], everywhere, 'service-help-codex-host-12', {}],
  ['service-help-required-profile', ['sts', 'help'], everywhere, 'service-help-codex-host-14', readOnly],
  ['service-help-last', ['xray', 'help'], everywhere, 'service-help-codex-host-15', {}],
  ['service-help-opted-out', ['ecs', 'help'], everywhere, null, optedOut],
  ['service-help-unlisted', ['acme-widgets', 'help'], everywhere, null, {}],
  ['version', ['--version'], everywhere, null, {}],
  // The commands the prefix exists for keep their own allowing rules.
  ['caller-identity', ['sts', 'get-caller-identity', '--profile', 'acme-read-only'], everywhere, 'caller-identity', readOnly],
  ['caller-identity-opted-out', ['sts', 'get-caller-identity', '--profile', 'acme-read-only'], everywhere, 'caller-identity',
    {...readOnly, ...optedOut}],
  ['describe-leading-profile', ['--profile', 'acme-read-only', 'ecs', 'describe-services', '--cluster', 'api', '--services', 'web'],
    everywhere, 'verb-inspect', readOnly],
  ['list-trailing-profile', ['elbv2', 'describe-target-health', '--target-group-arn', 'arn:aws:elasticloadbalancing:us-east-1:123456789012:targetgroup/web/0123456789abcdef', '--profile', 'acme-read-only'],
    everywhere, 'verb-inspect', readOnly],
  ['s3-ls', ['s3', 'ls', 's3://acme-assets/', '--profile', 'acme-read-only'], everywhere, 's3-ls', readOnly],
  // The profile gate still denies under the prefix.
  ['caller-identity-other-profile', ['sts', 'get-caller-identity', '--profile', 'acme-prod'], deny, null, readOnly],
  ['describe-without-profile', ['ecs', 'describe-services', '--cluster', 'api'], deny, null, readOnly],

  // Compared with 0.2.1.
  ['service-help-extra', ['ecs', 'help', 'extra'], null, null, {}],
  ['operation-help', ['ecs', 'describe-services', 'help'], null, null, {}],
  ['s3-rm', ['s3', 'rm', 's3://acme-assets/old.txt', '--profile', 'acme-read-only'], null, null, readOnly],
  ['s3-cp', ['s3', 'cp', 'build.zip', 's3://acme-assets/build.zip', '--profile', 'acme-read-only'], null, null, readOnly],
  ['ecs-update', ['ecs', 'update-service', '--cluster', 'api', '--service', 'web', '--force-new-deployment', '--profile', 'acme-read-only'],
    null, null, readOnly],
  ['secret-value', ['secretsmanager', 'get-secret-value', '--secret-id', 'api', '--profile', 'acme-read-only'], null, null, readOnly],
  ['configure-set', ['configure', 'set', 'region', 'us-east-1'], null, null, {}],
  ['describe-unscoped', ['ec2', 'describe-instances'], null, null, {}],
  ['logs-tail', ['logs', 'tail', '/ecs/web', '--since', '10m', '--profile', 'acme-read-only'], null, null, readOnly],
  ['help', ['help'], null, null, {}],
];

export const profiles = ['loose', 'recommended', 'strict'];

export function awsCase([name, args, , , variables], profile, expected) {
  return {name: `${name}-${profile}`, profile, argv: ['aws', ...args],
    ...(Object.keys(variables).length ? {variables} : {}), expected};
}

export const awsCodexPrefixCases = {
  schema_version: 1,
  cases: profiles.flatMap((profile, index) => rows
    .filter(([, , decisions]) => decisions)
    .map(row => awsCase(row, profile, row[2][index]))),
};
