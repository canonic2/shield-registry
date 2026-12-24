import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/cloudflare/build-action-settings.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

// Those packs review tools run through a package runner, except tools with their own pack.
test('npx, pnpm and bunx get the same decisions with the Node and Bun packs installed', {skip: !process.env.SHIELD_BINARY}, () => {
  const root = new URL('../../../', import.meta.url);
  const path = url => fileURLToPath(new URL(url, root));
  const folder = mkdtempSync(join(tmpdir(), 'cloudflare-runners-'));
  try {
    const cases = builder.cases.cases.filter(({argv}) => ['npx', 'npm', 'pnpm', 'bunx'].includes(argv?.[0]))
      // Node reviews `npm` forms it does not name, so `npm exec` still asks.
      .map(row => row.argv[0] === 'npm' && row.expected === 'allow' ? {...row, expected: 'ask'} : row);
    assert.ok(cases.length > 20);
    const file = join(folder, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, path('packs/canonic/cloudflare/0.3.0/pack.yml'), [file], {cwd: fileURLToPath(root),
      withPacks: ['baseline/0.21.28', 'node/0.8.0', 'bun/0.3.0'].map(pack => path(`packs/canonic/${pack}/pack.yml`))});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
