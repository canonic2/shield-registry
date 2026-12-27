import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseDocuments} from '../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../src/validation/shield-fixtures.mjs';
import {assertRelease} from './pack-release.mjs';

// Both download policies narrow a previous blanket restriction. Check every
// retained decision and replay the new boundaries beside Baseline too.
export function testDownloadDefaults(builder, cases, changes) {
  const {directory, previous} = builder;
  const root = new URL('../', import.meta.url);
  const path = file => fileURLToPath(new URL(file, directory));

  test('the release reproduces and changes only the named download decisions', async () => {
    const pack = await builder.buildPack();
    const files = await builder.caseFiles();
    await assertRelease({directory, pack, guide: builder.guide(), files});
    assert.equal(readFileSync(path('commands.json'), 'utf8'), await builder.commandIndex());
    const before = await caseDocuments(previous);
    const missing = new Set(Object.keys(changes));
    for (const row of before.flatMap(document => document.cases)) {
      if (!missing.delete(row.name)) continue;
      const [from, to] = changes[row.name];
      assert.equal(row.expected, from, row.name);
      row.expected = to;
    }
    assert.equal(missing.size, 0, [...missing].join(', '));
    assert.deepEqual(files.map(([, document]) => document), [...before, cases]);
  });

  test('Shield decides every fixture and the new cases alongside Baseline', {skip: !process.env.SHIELD_BINARY}, async () => {
    const files = (await builder.caseFiles()).map(([file]) => path(file));
    const cwd = fileURLToPath(root);
    const withPacks = [fileURLToPath(new URL('packs/canonic/baseline/0.21.29/pack.yml', root))];
    runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), files, {cwd});
    runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), files.slice(-1), {cwd, withPacks});
  });
}
