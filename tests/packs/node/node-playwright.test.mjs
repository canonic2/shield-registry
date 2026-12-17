// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {candidate, nodeEcosystemRelease} from '../../../src/packs/node/build-ecosystem.mjs';
import {nodePlaywrightCases} from '../../../src/packs/node/playwright-cases.mjs';
import {playwrightTools} from '../../../src/packs/node/playwright-policy.mjs';
import {splitCaseFiles} from '../../../src/validation/fixture-files.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

test('every reviewed Playwright operation has independent fixtures in all profiles', async () => {
  const {pack, cases, commands} = await nodeEcosystemRelease();
  assert.equal(new Set(nodePlaywrightCases.map(row => row.name)).size, nodePlaywrightCases.length);
  for (const [name, tool] of Object.entries(playwrightTools)) {
    const inventory = commands.commands.find(row => row.name === name);
    assert.ok(inventory?.rule_ids.length > 0, name);
    for (const [operation] of tool.operations) for (const profile of ['loose', 'recommended', 'strict']) {
      const prefix = [name, ...operation.split(' ')];
      assert.ok(nodePlaywrightCases.some(row => row.profile === profile && prefix.every((word, index) => row.argv?.[index] === word)),
        `${profile}: ${prefix.join(' ')}`);
    }
  }
  assert.deepEqual(cases.cases.slice(-nodePlaywrightCases.length), nodePlaywrightCases);
  // Browser work never acquires a metadata allowance merely because another
  // pack or manager supplies a broad development-loop permission.
  const ids = pack.rules.filter(row => row.id.startsWith('playwright-') && row.id.endsWith('-review'));
  assert.equal(ids.length, 4);
  assert.ok(ids.every(row => !row.fallback && row.decision === 'ask'));
  const disk = JSON.parse(await readFile(new URL('pack.yml', candidate)));
  assert.deepEqual(disk, pack);
});

test('production Shield evaluates Playwright decisions alone and with Baseline', {skip: !process.env.SHIELD_BINARY}, async t => {
  const temporary = await mkdtemp(join(tmpdir(), 'shield-node-playwright-'));
  t.after(() => rm(temporary, {recursive: true, force: true}));
  const files = [];
  for (const [name, document] of splitCaseFiles({schema_version: 1, cases: nodePlaywrightCases})) {
    const path = join(temporary, name);
    await writeFile(path, JSON.stringify(document));
    files.push(path);
  }
  const pack = fileURLToPath(new URL('pack.yml', candidate));
  const baseline = fileURLToPath(new URL('../../../packs/canonic/baseline/0.17.0/pack.yml', import.meta.url));
  for (const withPacks of [[], [baseline]]) {
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, pack, files, {withPacks, json: true});
    assert.equal(count, nodePlaywrightCases.length);
  }
  t.diagnostic(`Evaluated ${nodePlaywrightCases.length} Playwright decisions alone and with Baseline.`);
});
