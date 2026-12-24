import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/node/build-action-settings.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

test('packs for a tool still decide when it runs through npx', {skip: !process.env.SHIELD_BINARY}, () => {
  const root = new URL('../../../', import.meta.url);
  const pack = path => fileURLToPath(new URL(`packs/canonic/${path}/pack.yml`, root));
  const cases = [['npx wrangler deploy', 'ask'], ['npx wrangler delete', 'deny'], ['npx prisma migrate deploy', 'ask'], ['pnpm exec prisma migrate deploy', 'ask'], ['npx prisma validate', 'allow'], ['npx cowsay hello', 'allow']]
    .map(([command, expected]) => ({name: command, argv: command.split(' '), expected}));
  const folder = mkdtempSync(join(tmpdir(), 'node-tool-packs-'));
  try {
    const file = join(folder, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack('node/0.8.0'), [file],
      {cwd: fileURLToPath(root), withPacks: [pack('cloudflare/0.2.0'), pack('prisma/0.3.0')]});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
