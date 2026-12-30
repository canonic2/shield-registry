import assert from 'node:assert/strict';
import test from 'node:test';
import {buildPack, caseFiles, directory, guide, previous} from '../../../src/packs/ansible/build-host-verification.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('only the credentials review gains one exception', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, guide, files: await caseFiles()});
  const review = pack.rules.find(rule => rule.id === 'ansible-playbook-credentials');
  review.conditions.arguments.except_options.pop();
  assert.deepEqual({...pack, version: '0.4.0'}, json('pack.yml', previous));
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
});

test('Shield decides all Ansible fixtures', {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
