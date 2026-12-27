// A copy from S3 to a local file reads the account. It doesn't need
// permission to change remote infrastructure.
import {readFile} from 'node:fs/promises';
import {isMain} from '../../main.mjs';
import {allows, asks, findEntry} from '../shared/action-settings.mjs';
import {regex, writable} from '../shared/allow-by-default.mjs';
import {packDirectory} from '../shared/build-selector-compaction.mjs';
import {caseDocuments, writeRelease} from '../shared/build-format-2.mjs';
import {caseFileName} from '../shared/pack-format-2.mjs';
import {cases, nowAllowed, nowReviewed} from './s3-download-cases.mjs';

export const previous = packDirectory('aws', '0.4.0');
export const version = '0.4.1';
export const directory = packDirectory('aws', version);
const read = async file => JSON.parse(await readFile(new URL(file, previous)));

// The S3 source comes first. Require one local destination. A second URI,
// recursive copies and sync keep the resource_changes decision.
function downloadGrammar(stdout, listed = false) {
  const values = ['--region', listed ? {name: '--profile', match: {setting: 'read_only_profiles'}} : '--profile'];
  const flags = ['--no-cli-pager', '--no-sign-request', '--no-progress', '--only-show-errors', '--quiet', '--no-overwrite', '--dryrun'];
  return {
    kind: 'options', leading: {flags, values, interleaved: true},
    prefix: ['s3', 'cp', regex('s3://[A-Za-z0-9._-]+/(?:[^/]+/)*[^./][^/]*'), ...(stdout ? ['-'] : [])],
    flags, values, ...(listed && {require_all: ['--profile']}),
    operands: stdout ? false : {match: regex('[^:-][^:]*'), min: 1, max: 1},
  };
}

function downloadRules(rules, stdout) {
  const {executable, cwd} = findEntry(rules, 's3-copy-allowed').conditions;
  const id = stdout ? 's3-stdout' : 's3-download';
  const conditions = {domain: 'argv', executable, ...(stdout ? {} : {cwd}), arguments: downloadGrammar(stdout)};
  // A literal '-' has no output path. Still enforce the profile list, even
  // when the project also allows S3 uploads.
  const allow = listed => ({
    id: listed ? `${id}-listed` : id,
    when: [...allows('data_reads'), {setting: 'read_only_profiles', set: listed}],
    decision: 'allow', conditions,
    reason: stdout ? 'Read one S3 object on standard output.' : 'Download one S3 object into an approved folder.',
    ...(!stdout || listed ? {
      requirements: stdout ? {arguments: downloadGrammar(true, true)}
        : {argument_paths: {grammar: downloadGrammar(false, listed), operands: writable}},
      on_unmet: {decision: 'ask', message: stdout ? 'Use a listed read-only profile.'
        : listed ? 'Use a listed read-only profile and an approved destination away from protected files.'
          : 'Choose an approved destination away from protected files.'},
    } : {}),
  });
  return [allow(false), allow(true), {
    id: `${id}-review`, when: asks('data_reads'), decision: 'ask',
    reason: 'Review S3 downloads as requested by data_reads.', conditions,
  }];
}

export async function buildPack() {
  const pack = await read('pack.yml');
  pack.version = version;
  pack.capabilities.push('interleaved-leading-v1');
  const profiles = pack.settings.read_only_profiles;
  profiles.description = 'Limit automatic data reads to profiles named with --profile. Listed profiles also allow additional reads such as function configuration and console output, which may contain secrets. AWS IAM determines what each profile can do.';
  profiles.setup.question = 'Limit automatic AWS data reads to specific read-only profiles?';
  profiles.setup.unset = 'Follow data_reads without a profile list';
  pack.rules.push(...downloadRules(pack.rules, false), ...downloadRules(pack.rules, true));
  return pack;
}

export async function commandIndex() {
  const index = await read('commands.json');
  const added = (await buildPack()).rules.filter(rule => /^s3-(?:download|stdout)/.test(rule.id));
  index.commands.find(command => command.name === 'aws').rule_ids.push(...added.map(rule => rule.id));
  return JSON.stringify(index, null, 2) + '\n';
}

export async function caseFiles() {
  const retained = await caseDocuments(previous);
  for (const row of retained.flatMap(document => document.cases)) {
    if (nowAllowed.includes(row.name)) row.expected = 'allow';
    if (nowReviewed.includes(row.name)) row.expected = 'ask';
  }
  return [...retained, cases].map((document, index) => [caseFileName(index), document]);
}

export const guide = () => `# canonic/aws ${version}

Downloading one S3 object with \`aws s3 cp s3://bucket/key build/out.txt\` or
reading it with \`aws s3 cp s3://bucket/key -\` follows \`data_reads\` (default
\`allow\`). Choose \`ask\` to review those reads even
if you allow resource changes. If you set \`read_only_profiles\`, the command must
name a listed profile for automatic approval. A download can overwrite a local
file. Destinations outside approved write folders and protected paths still ask.

Uploads, S3-to-S3 copies, recursive transfers, sync and other copy options
retain their [0.4.0](../0.4.0/README.md) checks under \`resource_changes\`
(default \`ask\`). Custom endpoints and transport overrides keep their checks.

Regenerate with \`npm run build:pack -- aws\`.
Validate with \`npm test -- --shield /absolute/path/to/shield tests/packs/aws/aws-s3-downloads.test.mjs\`.
`;

if (isMain(import.meta.url)) await writeRelease(directory, previous, {
  pack: await buildPack(), cases: await caseFiles(), commands: await commandIndex(), guide: guide(),
});
