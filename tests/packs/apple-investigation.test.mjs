// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {candidate, previous, casesFile, investigationPack, investigationInventory} from '../../src/packs/apple/build-investigation.mjs';
import {investigationCases, retainedDecision, changedInvocations} from '../../src/packs/apple/investigation-cases.mjs';
import {caseFileNames} from '../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../src/validation/shield-fixtures.mjs';
const json = (name, root = candidate) => JSON.parse(readFileSync(new URL(name, root)));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('Apple investigation sources reproduce a successor without altering published policy', async () => {
  const pack = await investigationPack();
  assert.deepEqual(json('pack.yml'), pack);
  assert.deepEqual(json('commands.json'), await investigationInventory(pack));
  assert.equal(new Set(pack.rules.map(row => row.id)).size, pack.rules.length);
  const old = json('pack.yml', previous);
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  const validate = schemaValidator(schema);
  for (const document of [pack, investigationCases]) assert.equal(validate(document), true, JSON.stringify(validate.errors));
  assert.deepEqual(json(await casesFile()), investigationCases);
  let changed = 0;
  for (const name of await caseFileNames(previous)) {
    const expected = json(name, previous);
    for (const row of expected.cases) {
      const decision = retainedDecision(row.argv, row.profile, row.expected);
      if (decision !== row.expected) changed++;
      row.expected = decision;
    }
    assert.deepEqual(json(name), expected);
  }
  assert.equal(changed, changedInvocations.length * 6);
  const manifest = json('../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(name => name === 'packs/canonic/apple/0.1.2/pack.yml').length, 1);
});

test('Shield checks every new and retained Apple decision', {skip: !process.env.SHIELD_BINARY}, t => {
  return caseFileNames(candidate).then(files => {
    const result = runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), files.map(name => path(name)));
    t.diagnostic(`Evaluated ${result.count} Apple decisions with Shield.`);
  });
});

test('iPhone log filters compose with Baseline shell pipes and checked redirection', {skip: !process.env.SHIELD_BINARY}, t => {
  const scratch = mkdtempSync(join(tmpdir(), 'apple-investigation-'));
  t.after(() => rmSync(scratch, {recursive: true, force: true}));
  const sources = [
    ['trigger', 'idevicesyslog -u ExampleDevice --no-colors -m Interruption', 'allow'],
    ['audio', 'idevicesyslog --no-colors -m AudioPlayer | grep resume', 'allow'],
    ['output', 'idevicesyslog -p Acme > ./device.log', 'allow'],
    ['outside', 'idevicesyslog -p Acme > /outside/device.log', 'deny'],
  ];
  const file = join(scratch, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 1, cases: sources.map(([name, source, expected]) => ({name,
    profile: 'recommended', expected, input: {kind: 'shell', source, dialect: 'bash', original_input: {command: source}}}))}));
  runShieldFixtures(process.env.SHIELD_BINARY, path('pack.yml'), [file], {
    withPacks: [path('../../baseline/0.21.19/pack.yml')]});
});
