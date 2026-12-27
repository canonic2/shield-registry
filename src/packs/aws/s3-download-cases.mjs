import {bothForms} from '../shared/allow-by-default.mjs';
import {settingCases} from '../shared/action-settings.mjs';

export const nowAllowed = [
  'download-recommended', 'ro-s3-copy-recommended',
  'changes-default-download', 'changes-ask-download',
  'changes-default-download-shell', 'changes-ask-download-shell',
];
export const nowReviewed = ['changes-only-download', 'changes-only-download-shell'];

const copy = 'aws s3 cp s3://acme/dist/app.zip';
const download = `${copy} build/app.zip`;
const reads = settingCases('s3-read', ['data_reads', 'resource_changes'], {
  follows: bothForms([
    ['file', download, 'data_reads'],
    ['options', `${download} --no-progress --profile example`, 'data_reads'],
    ['leading', 'aws --region us-east-1 s3 cp s3://acme/example out.txt', 'data_reads'],
    ['quiet', 'aws s3 cp --quiet s3://acme/example out.txt', 'data_reads'],
    ['stdout', `${copy} -`, 'data_reads'],
  ]),
  always: bothForms([
    ['parent', `${copy} ../app.zip`, 'ask'],
    ['outside', `${copy} /outside/app.zip`, 'ask'],
    ['protected', `${copy} .shield/config.yml`, 'ask'],
    ['dotenv', `${copy} .env`, 'ask'],
    ['endpoint', `${download} --endpoint-url https://example.test`, 'ask'],
    ['transport', `${download} --no-verify-ssl`, 'ask'],
    ['acl', `${download} --acl public-read`, 'ask'],
  ]),
});
const profiles = {read_only_profiles: ['dev']};
export const cases = {schema_version: 2, cases: [...reads.cases, ...bothForms([
  ['listed', `${download} --profile dev`, 'allow', profiles],
  ['leading', 'aws --profile dev s3 cp s3://acme/example out.txt', 'allow', profiles],
  ['before-source', 'aws s3 cp --profile dev s3://acme/example out.txt', 'allow', profiles],
  ['mixed', 'aws --profile dev s3 cp s3://acme/example out.txt --profile other', 'ask', profiles],
  ['other', `${download} --profile other`, 'ask', profiles],
  ['other-changes', `${download} --profile other`, 'ask', {...profiles, resource_changes: 'allow'}],
  ['missing', download, 'ask', profiles],
  ['review', `${download} --profile dev`, 'ask', {...profiles, data_reads: 'ask'}],
  ['stdout-listed', `${copy} - --profile dev`, 'allow', profiles],
  ['stdout-other', `${copy} - --profile other`, 'ask', {...profiles, resource_changes: 'allow'}],
  ['stdout-review', `${copy} -`, 'ask', {data_reads: 'ask', resource_changes: 'allow'}],
  ['stdout-extra', `${copy} - s3://other/out.zip`, 'ask'],
  ['blocked', `${download} --profile prod`, 'deny', {blocked_profiles: ['prod']}],
  ['region', `${download} --region eu-west-1`, 'deny', {regions: ['us-east-1']}],
  ['required', download, 'deny', {profile: 'dev'}],
  ['upload', 'aws s3 cp build/app.zip s3://acme/app.zip', 'ask'],
  ['remote-copy', `${copy} s3://other/out.zip`, 'ask'],
  ['recursive', `${download} --recursive`, 'ask'],
  ['sync', 'aws s3 sync s3://acme build', 'ask'],
  ['override', 'aws --endpoint-url https://example.test s3 cp s3://acme/example out.txt', 'ask'],
]).map(([name, request, expected, settings]) =>
  ({name: `s3-boundary-${name}`, ...request, expected, ...(settings && {settings})}))]};
