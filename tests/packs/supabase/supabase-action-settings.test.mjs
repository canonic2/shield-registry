import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/supabase/build-action-settings.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

// Those packs review tools run through a package runner, except tools with their own pack.
test('npx and bunx get the same decisions with the Node and Bun packs installed', {skip: !process.env.SHIELD_BINARY}, () => {
  const root = new URL('../../../', import.meta.url);
  const path = url => fileURLToPath(new URL(url, root));
  const folder = mkdtempSync(join(tmpdir(), 'supabase-runners-'));
  try {
    const cases = builder.cases.cases.filter(({argv}) => ['npx', 'bunx'].includes(argv?.[0]));
    assert.ok(cases.length > 15);
    const file = join(folder, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, path('packs/canonic/supabase/0.3.0/pack.yml'), [file], {cwd: fileURLToPath(root),
      withPacks: ['node/0.8.0', 'bun/0.3.0'].map(pack => path(`packs/canonic/${pack}/pack.yml`))});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
