import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fullRunReason, planRelease, releasePaths } from '../../scripts/release.mjs';
import { releaseCommit, stuckRunMessage } from '../../src/registry/publish.mjs';

test('Only a new Shield version reruns every test', () => {
  const tested = {shield: 'shield 0.70.0', hub: 'hub 0.75.0'};
  // Rebuilding the same version, or a new Hub, keeps the affected-test selection.
  assert.equal(fullRunReason(tested, {...tested}), null);
  assert.equal(fullRunReason(tested, {...tested, hub: 'hub 0.76.0'}), null);
  assert.equal(fullRunReason(tested, {shield: 'shield 0.71.0'}), 'Shield changed from shield 0.70.0 to shield 0.71.0');
  assert.match(fullRunReason(undefined, tested), /no full run/);
  // A digest recorded before versions counts as a different Shield.
  assert.ok(fullRunReason({shield: '055fb1bf'}, tested));
  assert.equal(fullRunReason(tested, tested, true), '--full');
});

test('Release paths come from the environment, and an option wins', () => {
  const env = {CANONIC_CATALOG_ED25519_PRIVATE_KEY_PATH: '/keys/main.pem', CANONIC_RELEASE_SHIELD_PATH: '/bin/shield',
    CANONIC_RELEASE_HUB_PATH: ''};
  assert.deepEqual(releasePaths({}, env), {key: '/keys/main.pem', shield: '/bin/shield', hub: undefined});
  assert.deepEqual(releasePaths({shield: '/build/shield', hub: '/build/hub'}, env),
    {key: '/keys/main.pem', shield: '/build/shield', hub: '/build/hub'});
  assert.equal(releasePaths({}, {CANONIC_RELEASE_SHIELD_PATH: '~/bin/shield'}).shield, join(homedir(), 'bin/shield'));
});

test('A release commit names its new pack versions and refuses files outside the release', () => {
  const changed = ['README.md', 'packs/canonic/hub/0.1.19/cases.json', 'packs/canonic/hub/0.1.19/pack.yml',
    'packs/canonic/gate/0.2.16/pack.yml', 'public/catalog.json', 'release.json', 'scripts/hub-policy.mjs', 'tests/hub-pack.test.mjs'];
  assert.deepEqual(releaseCommit(changed), {paths: changed, message: 'Release hub 0.1.19, gate 0.2.16'});
  assert.equal(releaseCommit(['public/catalog.json', 'release.json']).message, 'Update registry release');
  // Builders, fixtures and the test runner live in src/, fixtures/ and test-support/ and ship with the packs they build.
  assert.deepEqual(releaseCommit(['src/packs/aws/build.mjs', 'fixtures/ios/Sample.app/embedded.mobileprovision', 'test-support/runner.mjs']).paths,
    ['src/packs/aws/build.mjs', 'fixtures/ios/Sample.app/embedded.mobileprovision', 'test-support/runner.mjs']);
  assert.throws(() => releaseCommit([...changed, '.release-tested.json', 'notes.txt']), /\.release-tested\.json, notes\.txt/);
  assert.throws(() => releaseCommit(['.shield/rules.yml']), /\.shield\/rules\.yml/);
});

test('A release of already committed sources names its versions from the signed output, once each', () => {
  assert.equal(releaseCommit(['README.md', 'public/catalog.json', 'public/packs/canonic/gate/0.2.18/pack.yml',
    'public/packs/canonic/hub/0.1.25/pack.yml', 'release.json']).message, 'Release gate 0.2.18, hub 0.1.25');
  assert.equal(releaseCommit(['packs/canonic/gate/0.2.18/pack.yml', 'public/packs/canonic/gate/0.2.18/pack.yml']).message,
    'Release gate 0.2.18');
});

test('A deleted pack document names a withdrawal, not a release', () => {
  const removed = new Set(['public/packs/canonic/docker/0.3.0/pack.yml', 'public/packs/canonic/supabase/0.2.0/pack.yml']);
  const exists = path => !removed.has(path);
  assert.equal(releaseCommit(['public/catalog.json', ...removed], exists).message, 'Withdraw docker 0.3.0, supabase 0.2.0');
  assert.equal(releaseCommit(['public/packs/canonic/docker/0.3.2/pack.yml', ...removed], exists).message,
    'Release docker 0.3.2; Withdraw docker 0.3.0, supabase 0.2.0');
});

test('A run GitHub never starts stops the release with a way to recover', () => {
  const message = stuckRunMessage('123', 10 * 60 * 1000);
  assert.match(message, /run 123 has had no job for 10 minutes/);
  assert.match(message, /gh workflow run publish\.yml --repo canonic2\/shield-registry --ref main/);
  assert.match(message, /npm run release -- --publish/);
});

test('A release adds its pack once and follows the signed catalog sequence', () => {
  const release = { sequence: 3, expires_at: '2099-01-01T00:00:00Z', packs: ['packs/canonic/acme/0.1.0/pack.yml'] };
  const added = planRelease(release, 6, 'packs/canonic/acme/0.2.0/pack.yml');
  assert.deepEqual(added.packs, ['packs/canonic/acme/0.1.0/pack.yml', 'packs/canonic/acme/0.2.0/pack.yml']);
  assert.equal(added.sequence, 7);
  assert.equal(added.catalog_version, 2);
  // Rerunning after a failed attempt changes nothing further.
  assert.deepEqual(planRelease(added, 6, 'packs/canonic/acme/0.2.0/pack.yml'), added);
});

test('A full catalog upgrades to indexed history without dropping releases', () => {
  const packs = Array.from({length:64}, (_, i) => `packs/canonic/acme/1.0.${i}/pack.yml`);
  const release = {sequence:1, catalog_version:3, packs};
  assert.deepEqual(planRelease(release, 1, packs[0]).packs, packs);
  const next=planRelease(release, 1, 'packs/canonic/acme/1.0.64/pack.yml');
  assert.equal(next.catalog_version,3);
  assert.equal(next.packs.length,65);
  assert.deepEqual(next.packs.slice(0,64),packs);
  assert.equal(release.packs.length, 64);
});

test('Duplicate manifest paths fail before release preparation', () => {
  const path = 'packs/canonic/acme/1.0.0/pack.yml';
  assert.throws(() => planRelease({packs:[path,path]}, 1, path), /duplicate pack paths/);
});
