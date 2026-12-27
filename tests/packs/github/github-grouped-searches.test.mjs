import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/github/build-grouped-searches.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const {directory, previous} = builder;
const skip = !process.env.SHIELD_BINARY;

test('the candidate only adds grouped searches to the list search check', async () => {
  const pack = await builder.buildPack();
  const files = await builder.caseFiles();
  await assertRelease({directory, pack, guide: builder.guide(), files});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await builder.commandIndex());
  const old = json('pack.yml', previous);
  const at = old.preconditions.findIndex(({id}) => id === builder.changedGate);
  const {requires_any, on_unmet, ...gate} = pack.preconditions[at];
  const {requires_any: before, on_unmet: refusal, ...rest} = old.preconditions[at];
  assert.deepEqual(gate, rest);
  assert.deepEqual(requires_any.slice(0, before.length), before);
  assert.equal(requires_any.length, before.length + 1);
  assert.equal(on_unmet.decision, refusal.decision);
  old.preconditions[at] = pack.preconditions[at];
  assert.deepEqual(pack, {...old, version: builder.version});
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('the new searches are decided the same way with Baseline installed', {skip}, async () => {
  const root = new URL('../../../', import.meta.url);
  const [file] = (await builder.caseFiles()).at(-1);
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [fileURLToPath(new URL(file, directory))],
    {cwd: fileURLToPath(root), withPacks: [fileURLToPath(new URL('packs/canonic/baseline/0.21.30/pack.yml', root))]});
  assert.equal(count, builder.cases.cases.length);
});
