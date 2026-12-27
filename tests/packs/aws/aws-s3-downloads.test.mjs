import assert from 'node:assert/strict';
import test from 'node:test';
import * as builder from '../../../src/packs/aws/build-s3-downloads.mjs';
import {cases, nowAllowed, nowReviewed} from '../../../src/packs/aws/s3-download-cases.mjs';
import {testDownloadDefaults} from '../../../test-support/download-defaults.mjs';
import {json} from '../../../test-support/pack-release.mjs';

testDownloadDefaults(builder, cases, Object.fromEntries([
  ...nowAllowed.map(name => [name, ['ask', 'allow']]),
  ...nowReviewed.map(name => [name, ['allow', 'ask']]),
]));

test('only the single-object download rules and profile explanation change', async () => {
  const old = json('pack.yml', builder.previous);
  const pack = await builder.buildPack();
  old.version = builder.version;
  old.capabilities.push('interleaved-leading-v1');
  const profiles = pack.settings.read_only_profiles;
  assert.match(profiles.setup.unset, /data_reads/);
  old.settings.read_only_profiles.description = profiles.description;
  old.settings.read_only_profiles.setup.question = profiles.setup.question;
  old.settings.read_only_profiles.setup.unset = profiles.setup.unset;
  assert.deepEqual(pack.rules.splice(old.rules.length).map(rule => rule.id),
    ['s3-download', 's3-download-listed', 's3-download-review', 's3-stdout', 's3-stdout-listed', 's3-stdout-review']);
  assert.deepEqual(pack, old);
});
