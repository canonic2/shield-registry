import assert from 'node:assert/strict';
import test from 'node:test';
import * as builder from '../../../src/packs/gate/build-action-settings.mjs';
import * as git from '../../../src/packs/git/build-action-settings.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

test('Gate and Git declare the shared settings identically', () => {
  assert.deepEqual(Object.keys(builder.settings), ['force_pushes', 'remote_branch_deletion', 'remote_changes']);
  for (const name of Object.keys(builder.settings)) assert.deepEqual(builder.settings[name], git.settings[name]);
});
