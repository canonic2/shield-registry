// Pack format 1: these releases are checked without Shield, which reads only format 2.
import assert from 'node:assert/strict';
import {nodeEngineCasesPath} from '../../../src/packs/node/engine-cases.mjs';
import {spawnSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {mkdtempSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import test from 'node:test';
import {compactRelease, compactSelectors, packDirectory, releases} from '../../../src/packs/shared/build-selector-compaction.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {formatOneSchema as schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {rustEnvironmentPreview} from '../../../src/packs/rust/environment-preview.mjs';

const read = (directory, name) => readFile(new URL(name, directory), 'utf8');
const readJSON = async (directory, name) => JSON.parse(await read(directory, name));

test('Selector compaction preserves correlated pairs, exact arguments and distinct review', () => {
  const rule = (id, executable, verb, overrides = {}) => ({
    id, conditions: {domain: 'argv', executable, arguments: {kind: 'exact', values: [verb]}},
    decision: 'allow', ...overrides,
  });
  const source = {rules: [
    rule('a-help', 'a', '--help'),
    rule('b-help', 'b', '--help'),
    rule('b-version', 'b', '--version'),
    rule('c-version', 'c', '--version', {decision: 'ask', reason: 'Review the version probe.'}),
  ]};
  const {pack, replacements} = compactSelectors(source);
  assert.deepEqual(pack.rules, [
    rule('a-help', {one_of: ['a', 'b']}, '--help'),
    ...source.rules.slice(2),
  ]);
  assert.deepEqual(replacements, new Map([['b-help', 'a-help']]));
  assert.deepEqual(source.rules[0], rule('a-help', 'a', '--help'));
});

const validate = schemaValidator(schema);
const manifest = await readJSON(import.meta.url, '../../../release.json');

for (const [name, previousVersion, version] of releases) {
  const previous = packDirectory(name, previousVersion);
  const directory = packDirectory(name, version);

  test(`${name} compact release reproduces and retains every previous fixture`, async () => {
    const old = await readJSON(previous, 'pack.yml');
    const next = await readJSON(directory, 'pack.yml');
    const {pack, inventory, readme} = await compactRelease(name, previousVersion, version);
    assert.equal(await read(directory, 'pack.yml'), JSON.stringify(pack) + '\n');
    assert.ok(next.rules.length < old.rules.length);
    assert.ok(validate(next), JSON.stringify(validate.errors));
    assert.equal(await read(directory, 'commands.json'), JSON.stringify(inventory, null, 2) + '\n');
    const ids = new Set(next.rules.map(rule => rule.id));
    for (const command of inventory.commands) {
      assert.ok(command.rule_ids.every(id => ids.has(id)), command.name);
    }
    assert.equal(await read(directory, 'README.md'), readme);
    const fixtures = await caseFileNames(previous);
    assert.deepEqual(await caseFileNames(directory), fixtures);
    for (const file of fixtures) assert.equal(await read(directory, file), await read(previous, file));
    assert.equal(await read(directory, 'LICENSE'), await read(previous, 'LICENSE'));
    assert.ok(manifest.packs.includes(`packs/canonic/${name}/${version}/pack.yml`));
  });

  test(`Shield preserves ${name} decision fixtures after compaction`,
    {skip: !process.env.SHIELD_BINARY}, async t => {
      const owner = mkdtempSync(join(tmpdir(), 'shield-selector-compaction-'));
      t.after(() => rmSync(owner, {recursive: true, force: true}));
      let cases = 0;
      for (const file of await caseFileNames(directory)) {
        const fixtures = name === 'rust' && file === 'cases-2.json'
          ? rustEnvironmentPreview(owner) : nodeEngineCasesPath(new URL(file, directory).pathname);
        const result = spawnSync(process.env.SHIELD_BINARY, ['__internal', 'test-pack',
          '--pack', new URL('pack.yml', directory).pathname, '--cases', fixtures],
          {encoding: 'utf8', timeout: 60_000, maxBuffer: 16 * 1024 * 1024});
        assert.ifError(result.error);
        const report = JSON.parse(result.stdout || '{}');
        assert.equal(result.status, 0,
          `${file}: ${JSON.stringify(report.cases?.filter(row => !row.passed) ?? report)}${result.stderr}`);
        const count = (await readJSON(directory, file)).cases.length;
        assert.equal(report.cases.length, count);
        cases += count;
      }
      t.diagnostic(`Verified ${cases} decisions.`);
    });
}
