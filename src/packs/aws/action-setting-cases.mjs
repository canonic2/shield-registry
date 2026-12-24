// Independent expected decisions for AWS 0.4.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms} from '../shared/allow-by-default.mjs';

const names = ['resource_changes', 'data_reads'];
const changes = settingCases('changes', names, {fallback: 'ask', follows: bothForms([
  ['create', 'aws ec2 create-vpc --cidr-block 10.0.0.0/16', 'resource_changes'],
  ['update', 'aws --region us-east-1 ecs update-service --cluster acme --service web --force-new-deployment', 'resource_changes'],
  ['code', 'aws lambda update-function-code --function-name acme --zip-file fileb://build/acme.zip', 'resource_changes'],
  ['object', 'aws s3api put-object --bucket acme --key example --body build/example.txt', 'resource_changes'],
  ['stop', 'aws ec2 stop-instances --instance-ids i-example', 'resource_changes'],
  ['item', 'aws dynamodb put-item --table-name Acme --item file://item.json', 'resource_changes'],
  ['deploy', 'aws cloudformation deploy --stack-name acme --template-file template.yml', 'resource_changes'],
  ['bucket', 'aws s3 mb s3://acme', 'resource_changes'],
  ['upload', 'aws s3 cp build/app.zip s3://acme/app.zip', 'resource_changes'],
  ['download', 'aws s3 cp s3://acme/app.zip build/app.zip', 'resource_changes'],
  ['sync', 'aws s3 sync build s3://acme --size-only --profile example', 'resource_changes'],
]), always: bothForms([
  ['inspect', 'aws ec2 describe-instances', 'allow'],
  ['list', 'aws s3 ls s3://acme', 'allow'],
  // Destroying, access, money, protection and running code.
  ['delete', 'aws ec2 delete-vpc --vpc-id vpc-example', 'ask'],
  ['terminate', 'aws ec2 terminate-instances --instance-ids i-example', 'ask'],
  ['remove', 'aws s3 rm s3://acme/example', 'ask'],
  ['move', 'aws s3 mv s3://acme/one s3://acme/two', 'ask'],
  ['sync-delete', 'aws s3 sync build s3://acme --delete', 'ask'],
  ['sync-delete-short', 'aws s3 sync build s3://acme --del', 'ask'],
  ['role', 'aws iam create-role --role-name acme', 'ask'],
  ['bucket-policy', 'aws s3api put-bucket-policy --bucket acme --policy file://policy.json', 'ask'],
  ['copy-public', 'aws s3 cp build/app.zip s3://acme/app.zip --acl public-read', 'ask'],
  ['copy-grant', 'aws s3 cp build/app.zip s3://acme/app.zip --grants read=uri=example', 'ask'],
  ['purchase', 'aws ec2 purchase-host-reservation --offering-id example', 'ask'],
  ['trail', 'aws cloudtrail stop-logging --name acme', 'ask'],
  ['detector', 'aws guardduty disable-organization-admin-account --admin-account-id 123456789012', 'ask'],
  ['invoke', 'aws lambda invoke --function-name acme build/out.json', 'ask'],
  ['command', 'aws ssm send-command --document-name acme', 'ask'],
  ['unknown', 'aws future operation', 'ask'],
  // Files and endpoints elsewhere.
  ['code-outside', 'aws lambda update-function-code --function-name acme --zip-file fileb:///outside/acme.zip', 'ask'],
  ['code-attached', 'aws lambda update-function-code --function-name acme --zip-file=fileb:///outside/acme.zip', 'ask'],
  ['input-parent', 'aws ec2 create-vpc --cli-input-json file://../vpc.json', 'ask'],
  ['input-environment', 'aws ssm put-parameter --name acme --value file://.env', 'ask'],
  ['body-outside', 'aws s3api put-object --bucket acme --key example --body /outside/example.txt', 'ask'],
  ['body-abbreviated', 'aws s3api put-object --bucket acme --key example --bod /outside/example.txt', 'ask'],
  ['template-outside', 'aws cloudformation deploy --stack-name acme --template-file /outside/template.yml', 'ask'],
  ['upload-outside', 'aws s3 cp /outside/app.zip s3://acme/app.zip', 'ask'],
  ['upload-environment', 'aws s3 cp .env s3://acme/example', 'ask'],
  ['download-outside', 'aws s3 cp s3://acme/app.zip /outside/app.zip', 'ask'],
  ['endpoint', 'aws ec2 create-vpc --endpoint-url https://example.test', 'ask'],
  ['copy-endpoint', 'aws s3 cp build/app.zip s3://acme/app.zip --endpoint-url https://example.test', 'ask'],
  ['copy-insecure', 'aws s3 cp build/app.zip s3://acme/app.zip --no-verify-ssl', 'ask'],
  // Secrets.
  ['secret', 'aws secretsmanager get-secret-value --secret-id acme', 'deny'],
  ['key', 'aws ec2 create-key-pair --key-name acme', 'deny'],
  ['key-file', 'aws ec2 create-key-pair --cli-input-json file:///outside/key.json', 'deny'],
  ['api-key-file', 'aws --region us-east-1 appsync create-api-key --cli-input-json=file:///outside/key.json', 'deny'],
])});

const reads = settingCases('reads', names, {follows: bothForms([
  ['scan', 'aws dynamodb scan --table-name Acme', 'data_reads'],
  ['item', 'aws dynamodb get-item --table-name Acme --key file://key.json', 'data_reads'],
  ['events', 'aws logs filter-log-events --log-group-name /aws/lambda/acme', 'data_reads'],
  ['log-query', 'aws logs start-query --log-group-name acme --query-string example', 'data_reads'],
  ['trail', 'aws cloudtrail lookup-events', 'data_reads'],
  ['results', 'aws athena get-query-results --query-execution-id example', 'data_reads'],
  ['execution', 'aws stepfunctions get-execution-history --execution-arn example', 'data_reads'],
]), always: bothForms([
  // Reads that consume a message, or commonly show secrets.
  ['receive', 'aws sqs receive-message --queue-url example', 'ask'],
  ['task', 'aws stepfunctions get-activity-task --activity-arn example', 'ask'],
  ['function', 'aws lambda get-function-configuration --function-name acme', 'ask'],
  ['console', 'aws ec2 get-console-output --instance-id i-example', 'ask'],
  ['scan-endpoint', 'aws dynamodb scan --table-name Acme --endpoint-url https://example.test', 'ask'],
])});

export const actionSettingCases = {schema_version: 2, cases: [...changes.cases, ...reads.cases,
  ...[['listed', '--profile acme-readonly', 'allow'], ['other', '--profile acme-admin', 'ask'], ['none', '', 'ask']].flatMap(([name, option, expected]) =>
    [['scan', 'aws dynamodb scan --table-name Acme'], ['query', 'aws logs start-query --log-group-name acme']].map(([read, command]) =>
      ({name: `read-only-${read}-${name}`, argv: `${command} ${option}`.trim().split(' '), settings: {read_only_profiles: ['acme-readonly']}, expected}))),
  // Profile restrictions still refuse, also when a file check would ask.
  ...[['blocked', 'item.json'], ['blocked-file', '/outside/item.json']].map(([name, file]) => ({name: `profile-${name}`,
    argv: ['aws', 'dynamodb', 'put-item', '--profile', 'acme-admin', '--item', `file://${file}`], settings: {blocked_profiles: ['acme-admin'], resource_changes: 'allow'}, expected: 'deny'})),
]};

/** Retained cases that are now allowed. */
export const nowAllowed = ['ro-unset-recommended', 'allowed-query-recommended', 'logs-recommended', 'data-recommended'];
