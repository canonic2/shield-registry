import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {candidate, caseFiles, githubAllowByDefaultInventory, githubAllowByDefaultPack, guide, previous, removedGates, retainedCases, version}
  from '../../../src/packs/github/build-allow-by-default.mjs';
import {allowByDefaultCases, changedDecision, families} from '../../../src/packs/github/allow-by-default-cases.mjs';
import {format2Cases, format2Pack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';

const read = (name, root = candidate) => readFileSync(new URL(name, root));
const json = (name, root = candidate) => JSON.parse(read(name, root));
const path = (name, root = candidate) => fileURLToPath(new URL(name, root));

test('GitHub allows by default and keeps every rule of 0.11.27 but one', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await githubAllowByDefaultPack());
  const old = json('pack.yml', previous);
  const ids = pack.rules.map(rule => rule.id);
  const gates = pack.preconditions.map(gate => gate.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.equal(new Set(gates).size, gates.length);
  assert.deepEqual(old.rules.map(rule => rule.id).filter(id => !ids.includes(id)), ['review-auth']);
  assert.deepEqual(old.preconditions.map(gate => gate.id).filter(id => !gates.includes(id)).sort(), [...removedGates].sort());
  assert.deepEqual(json('commands.json'), await githubAllowByDefaultInventory());
  assert.equal(String(read('README.md')), guide(pack));
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  assert.equal(pack.schema_version, 2);
  assert.ok(pack.rules.every(rule => typeof rule.decision === 'string'));
  const validate = schemaValidator(schema);
  for (const document of [pack, ...(await caseFiles()).map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('../../../release.json', import.meta.url);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

test('Retained cases change only where a reviewed family says so', async () => {
  const retained = await caseFileNames(previous);
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(candidate), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  // The Recommended cases of 0.11.27, changed only by family, then the new ones.
  const known = new Set();
  const expected = [];
  for (const name of retained) {
    for (const row of json(name, previous).cases) {
      known.add(row.name.replace(/-(?:loose|recommended|strict)$/, ''));
      if (row.profile !== 'recommended') continue;
      const {profile, variables, ...rest} = row;
      expected.push({...rest, ...(variables ? {settings: variables} : {}), expected: changedDecision(row) ?? row.expected});
    }
    assert.deepEqual(format2Cases(await retainedCases(name))?.cases ?? [],
      json(name, previous).cases.filter(row => row.profile === 'recommended').map(row => {
        const {profile, variables, ...rest} = row;
        return {...rest, ...(variables ? {settings: variables} : {}), expected: changedDecision(row) ?? row.expected};
      }), name);
  }
  expected.push(...format2Cases(allowByDefaultCases).cases);
  assert.deepEqual(files.flatMap(([, document]) => document.cases), expected);
  const listed = families.flatMap(family => family.rows);
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(listed.filter(name => !known.has(name)), []);
});

function run(pack, cases) {
  const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack', '--pack', pack, '--cases', cases],
    {encoding: 'utf8', timeout: 300_000, maxBuffer: 64 * 1024 * 1024});
  assert.ifError(result.error);
  const report = JSON.parse(result.stdout || '{}');
  const failed = report.cases?.filter(row => !row.passed).map(row => `${row.name}: expected ${row.expected}, got ${row.actual}`);
  assert.equal(result.status, 0, `${cases}: ${JSON.stringify(failed ?? report, null, 1)}${result.stderr}`);
  return report;
}

test('Shield decides the new and retained GitHub requests', {skip: !process.env.SHIELD_BINARY}, async () => {
  for (const name of (await caseFileNames(candidate)).reverse()) assert.equal(run(path('pack.yml'), path(name)).cases.length, json(name).cases.length);
});

test('0.11.27 refused the reported request', {skip: !process.env.SHIELD_BINARY}, t => {
  const temporary = mkdtempSync(join(tmpdir(), 'shield-github-default-'));
  t.after(() => rmSync(temporary, {recursive: true, force: true}));
  const cases = ['rate-limit', 'api-user', 'help-reference'].map(name => allowByDefaultCases.cases
    .find(row => row.name === `default-scoped-${name}-recommended`)).map(row => ({...row, expected: 'deny'}));
  const file = join(temporary, 'cases.json');
  writeFileSync(file, JSON.stringify(format2Cases({schema_version: 1, cases})));
  // 0.11.27 in format 2, with its Recommended decisions.
  const earlier = join(temporary, 'previous.json');
  writeFileSync(earlier, JSON.stringify(format2Pack(json('pack.yml', previous))));
  run(earlier, file);
});
