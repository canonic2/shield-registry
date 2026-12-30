import assert from 'node:assert/strict';
import {mkdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import * as builder from '../../../src/packs/sqlite/build-backup-guidance.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

testActionSettings(builder);

const skip = !process.env.SHIELD_BINARY || process.platform === 'win32';
test('the hook explains the embedded destination for an absolute path inside the project', {skip}, t => {
  const {project, scratch, home, decide} = scratchpad(t, [['sqlite', builder.directory, builder.version]]);
  const source = join(scratch, 'one.db');
  writeFileSync(source, '');
  mkdirSync(join(project, 'target'));
  symlinkSync(home, join(project, 'outside'));
  const backup = path => decide(`sqlite3 -readonly "${source}" ".backup '${path}'"`);
  assert.equal(backup('target/copy.db').decision, 'allow');
  for (const folder of ['target', 'outside', '.git']) {
    const result = backup(join(project, folder, 'copy.db'));
    assert.equal(result.decision, 'ask');
    assert.match(`${result.reason} ${result.context}`, /\.backup 'target\/qa\/copy\/one.db'/);
    assert.doesNotMatch(`${result.reason} ${result.context}`, /standard input/);
  }
});
