import assert from 'node:assert/strict';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/bun/build-action-settings.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

test('the Prisma pack decides about Prisma through Bun', {skip: !process.env.SHIELD_BINARY}, () => {
  const root = new URL('../../../', import.meta.url);
  const pack = path => fileURLToPath(new URL(`packs/canonic/${path}/pack.yml`, root));
  const cases = [['bunx prisma validate', 'allow'], ['bunx prisma migrate deploy', 'ask'], ['bun x prisma migrate deploy', 'ask'],
    ['bunx prisma migrate reset', 'deny'], ['bunx cowsay hello', 'allow']]
    .map(([command, expected]) => ({name: command, argv: command.split(' '), expected}));
  const folder = mkdtempSync(join(tmpdir(), 'bun-tool-packs-'));
  try {
    const file = join(folder, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack('bun/0.3.0'), [file],
      {cwd: fileURLToPath(root), withPacks: [pack('prisma/0.3.0'), pack('baseline/0.21.28')]});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
