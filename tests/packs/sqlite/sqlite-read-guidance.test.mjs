import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import * as builder from '../../../src/packs/sqlite/build-read-guidance.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

testActionSettings(builder);

const skip = !process.env.SHIELD_BINARY || process.platform === 'win32';
test('the hook explains the embedded .read path instead of blaming stdin while allowing relative and cd forms',
  {skip}, t => {
    const {project, scratch, decide} = scratchpad(t, [['sqlite', builder.directory, builder.version]]);
    const db = join(scratch, 'x.db');
    const projectSql = join(project, 'schema.sql');
    const scratchSql = join(scratch, 'schema.sql');
    writeFileSync(db, '');
    writeFileSync(projectSql, 'SELECT 1;\n');
    writeFileSync(scratchSql, 'SELECT 1;\n');

    assert.equal(decide(`sqlite3 "${db}" '.read schema.sql'`).decision, 'allow');
    assert.equal(decide(`cd "${scratch}" && sqlite3 x.db '.read schema.sql'`).decision, 'allow');

    for (const sqlPath of [projectSql, scratchSql]) {
      const result = decide(`sqlite3 "${db}" ".read ${sqlPath}"`);
      assert.equal(result.decision, 'ask');
      assert.match(`${result.reason} ${result.context}`, /\.read/);
      assert.doesNotMatch(`${result.reason} ${result.context}`, /standard input/);
    }
  });
