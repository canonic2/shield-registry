// Independent expected decisions for AWS CDK and SAM 0.3.0.
import {settingCases} from '../shared/action-settings.mjs';
import {bothForms, shell} from '../shared/allow-by-default.mjs';

const names = ['resource_changes', 'data_reads'];
const changes = settingCases('changes', names, {fallback: 'ask', follows: bothForms([
  ['cdk-deploy', 'cdk deploy', 'resource_changes'],
  ['cdk-deploy-stack', 'cdk --profile=example deploy Acme --hotswap', 'resource_changes'],
  ['cdk-deploy-assembly', 'cdk --app cdk.out deploy --no-execute', 'resource_changes'],
  ['cdk-watch', 'cdk watch', 'resource_changes'],
  ['cdk-rollback', 'cdk rollback Acme', 'resource_changes'],
  ['cdk-import', 'cdk import Acme', 'resource_changes'],
  ['sam-deploy', 'sam deploy --stack-name acme --capabilities CAPABILITY_IAM --no-confirm-changeset', 'resource_changes'],
  ['sam-sync', 'sam --region us-east-1 sync --stack-name acme', 'resource_changes'],
  ['sam-package', 'sam package --resolve-s3', 'resource_changes'],
]), always: [...bothForms([
  ['cdk-synth', 'cdk synth', 'allow'],
  ['cdk-synth-output', 'cdk synth --output build/assembly', 'allow'],
  ['cdk-list', 'cdk ls', 'allow'],
  ['cdk-diff', 'cdk diff Acme', 'allow'],
  ['cdk-init', 'cdk init app --language typescript', 'allow'],
  ['sam-build', 'sam build --use-container', 'allow'],
  ['sam-validate', 'sam validate --lint --template template.yaml', 'allow'],
  ['sam-invoke', 'sam local invoke Acme --event events/event.json', 'allow'],
  ['sam-api', 'sam local start-api --host 127.0.0.1 --port 3000', 'allow'],
  ['sam-list', 'sam list resources --stack-name acme', 'allow'],
  // Destroying.
  ['cdk-destroy', 'cdk destroy --force', 'deny'],
  ['cdk-destroy-output', 'cdk destroy --output=/outside', 'deny'],
  ['cdk-destroy-app', 'cdk --app cdk.out destroy Acme', 'deny'],
  ['cdk-gc', 'cdk gc', 'deny'],
  ['sam-delete', 'sam delete --no-prompts', 'deny'],
  ['sam-delete-outside', 'sam delete --config-file=/outside/samconfig.toml', 'deny'],
  // Access, other roles, other code and remote execution.
  ['cdk-bootstrap', 'cdk bootstrap', 'ask'],
  ['cdk-no-approval', 'cdk deploy --require-approval never', 'ask'],
  ['cdk-no-approval-attached', 'cdk deploy --require-approval=never', 'ask'],
  ['cdk-role', 'cdk deploy --role-arn example', 'ask'],
  ['cdk-role-short', 'cdk -r example deploy', 'ask'],
  ['cdk-build-command', 'cdk synth --build example', 'ask'],
  ['sam-role', 'sam deploy --role-arn example', 'ask'],
  ['sam-pipeline', 'sam pipeline bootstrap', 'ask'],
  ['sam-remote', 'sam remote invoke Acme', 'ask'],
  ['sam-template', 'sam init --location https://example.com/template', 'ask'],
  ['sam-host', 'sam local start-api --host 0.0.0.0', 'ask'],
  // Files elsewhere.
  ['cdk-output-outside', 'cdk synth --output /outside/assembly', 'ask'],
  ['cdk-output-attached', 'cdk synth --output=/outside/assembly', 'ask'],
  ['cdk-plugin-outside', 'cdk --plugin /outside/plugin synth', 'ask'],
  ['cdk-deploy-outside', 'cdk deploy --app=/outside/assembly', 'ask'],
  ['sam-event-outside', 'sam local invoke --event /outside/event.json', 'ask'],
  ['sam-template-short', 'sam build -t/outside/template.yaml', 'ask'],
  ['sam-deploy-outside', 'sam deploy --template-file ../template.yaml', 'ask'],
  ['sam-environment', 'sam local invoke --env-vars .env', 'ask'],
  ['cdk-unknown', 'cdk future-command', 'ask'],
]),
['cdk-app-command', {argv: ['cdk', 'synth', '--app', 'node app.js']}, 'ask'],
['cdk-app-command-attached', {argv: ['cdk', 'deploy', '--app=node app.js']}, 'ask'],
['cdk-app-command-short', {argv: ['cdk', '-a', 'node app.js', 'ls']}, 'ask'],
['cwd-outside', shell('cd / && cdk synth'), 'ask'],
]});
const reads = settingCases('reads', names, {follows: bothForms([
  ['sam-logs', 'sam logs --stack-name acme --cw-log-group /aws/lambda/acme', 'data_reads'],
  ['sam-traces', 'sam traces', 'data_reads'],
]), always: bothForms([
  ['sam-follow', 'sam logs --stack-name acme --tail', 'ask'],
  ['sam-follow-short', 'sam logs --stack-name acme -t', 'ask'],
])});
export const actionSettingCases = {schema_version: 2, cases: [...changes.cases, ...reads.cases]};

/** Retained cases that are now allowed. */
export const nowAllowed = [
  'cdk-10-recommended', 'cdk-11-recommended', 'cdk-13-recommended', 'cdk-16-recommended', 'cdk-17-recommended', 'cdk-18-recommended', 'cdk-19-recommended', 'cdk-20-recommended', 'cdk-21-recommended', 'cdk-23-recommended', 'cdk-24-recommended', 'cdk-25-recommended', 'cdk-26-recommended', 'cdk-27-recommended', 'cdk-28-recommended', 'cdk-32-recommended',
  'sam-6-recommended', 'sam-43-recommended', 'sam-47-recommended', 'sam-48-recommended', 'sam-49-recommended', 'sam-50-recommended', 'sam-53-recommended', 'sam-56-recommended', 'sam-60-recommended', 'sam-67-recommended', 'sam-71-recommended',
];
