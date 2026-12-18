import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {allowByDefaultPack, caseFiles, commandInventory, commands, directory, guide, previous, version}
  from '../../../src/packs/ansible/build-allow-by-default.mjs';
import {allowByDefaultCases} from '../../../src/packs/ansible/allow-by-default-cases.mjs';
import {serializeCases, serializePack} from '../../../src/packs/shared/pack-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const root = new URL('../../../', import.meta.url);
const read = (name, from = directory) => readFileSync(new URL(name, from), 'utf8');
const json = (name, from) => JSON.parse(read(name, from));

test('the candidate reproduces its builder and keeps 0.2.0 metadata', async () => {
  const pack = await allowByDefaultPack();
  assert.equal(read('pack.yml'), serializePack(pack));
  assert.equal(read('README.md'), guide());
  assert.deepEqual(json('commands.json'), commandInventory(pack));
  assert.equal(read('LICENSE'), read('LICENSE', previous));
  const files = caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.equal(read(name), serializeCases(document), name);

  const old = json('pack.yml', previous);
  const strip = ({version: _, capabilities: __, rules: ___, ...rest}) => rest;
  assert.deepEqual(strip(pack), strip(old));
  assert.equal(pack.version, version);
  assert.equal(pack.schema_version, 2);
  assert.ok(old.capabilities.every(capability => pack.capabilities.includes(capability)));
  assert.equal(new Set(pack.rules.map(rule => rule.id)).size, pack.rules.length);
  // Every executable has a rule, and none of them asks about every form.
  for (const row of commandInventory(pack).commands) assert.ok(row.rule_ids.length > 0, row.name);
  assert.deepEqual(commandInventory(pack).commands.map(row => row.name), commands);
  for (const rule of pack.rules.filter(rule => rule.conditions.arguments.kind === 'any' && rule.decision !== 'allow'))
    assert.match(rule.id, /^ansible-(console|pull)-operation$/, rule.id);

  const validate = schemaValidator(schema);
  for (const document of [pack, ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
  const manifest = json('release.json', root);
  assert.equal(manifest.packs.filter(entry => entry === `packs/canonic/ansible/${version}/pack.yml`).length, 1);
  assert.deepEqual(manifest.commands['canonic/ansible'], commands);
});

test('the fixtures cover the reported request and every decision', () => {
  const rows = allowByDefaultCases.cases;
  assert.equal(new Set(rows.map(row => row.name)).size, rows.length);
  const reported = rows.find(row => row.name === 'reported');
  assert.deepEqual(reported.argv.slice(1), ['--syntax-check', 'playbooks/site.yml']);
  assert.equal(reported.expected, 'allow');
  for (const decision of ['allow', 'ask', 'deny']) assert.ok(rows.some(row => row.expected === decision), decision);
});

// Local releases supply Shield. CI runs the checks above.
test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(file => fileURLToPath(new URL(file, directory)));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files,
    {cwd: fileURLToPath(root)});
  assert.equal(count, allowByDefaultCases.cases.length);
});

// Python's interpreter rules are fallbacks, so the Ansible executables in a
// virtual environment keep these decisions. Rows outside Ansible are left out:
// Baseline decides those.
test('Python and Baseline do not change the decisions', {skip: !process.env.SHIELD_BINARY}, t => {
  const scratch = mkdtempSync(join(tmpdir(), 'ansible-companions-'));
  t.after(() => rmSync(scratch, {recursive: true, force: true}));
  const file = join(scratch, 'cases.json');
  const cases = allowByDefaultCases.cases.filter(row => !['unknown-cli', 'mcp'].includes(row.name));
  writeFileSync(file, JSON.stringify({...allowByDefaultCases, cases}));
  const withPacks = ['packs/canonic/python/0.2.0/pack.yml', 'packs/canonic/baseline/0.21.23/pack.yml']
    .map(path => fileURLToPath(new URL(path, root)));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file],
    {cwd: fileURLToPath(root), withPacks});
  assert.equal(count, cases.length);
});
