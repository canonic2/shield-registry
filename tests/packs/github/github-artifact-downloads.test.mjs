import assert from 'node:assert/strict';
import test from 'node:test';
import {cases} from '../../../src/packs/github/artifact-download-cases.mjs';
import * as builder from '../../../src/packs/github/build-artifact-downloads.mjs';
import {testDownloadDefaults} from '../../../test-support/download-defaults.mjs';
import {json} from '../../../test-support/pack-release.mjs';

testDownloadDefaults(builder, cases, {
  'download-all-unconfigured-recommended': ['deny', 'allow'],
  'run-download-no-allowlist-recommended': ['deny', 'allow'],
});

test('all destination checks and configured repository restrictions survive', async () => {
  const old = json('pack.yml', builder.previous);
  const pack = await builder.buildPack();
  old.version = builder.version;
  old.rules = old.rules.filter(rule => rule.id !== 'run-download-repository-unconfigured');
  const download = old.rules.find(rule => rule.id === 'run-download');
  delete download.when;
  download.reason = pack.rules.find(rule => rule.id === download.id).reason;
  const gate = old.preconditions.findIndex(rule => rule.id === 'cli-run-download-repo');
  assert.equal(pack.preconditions[gate].on_unmet.decision, 'deny');
  old.preconditions[gate] = pack.preconditions[gate];
  assert.deepEqual(pack, old);
});
