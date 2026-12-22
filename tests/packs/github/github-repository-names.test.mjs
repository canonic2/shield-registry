import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseFiles, directory, guide, messages, previous, repositoryNamesPack, shieldRange, version}
  from '../../../src/packs/github/build-repository-names.mjs';
import {nowAllowed, repositoryNameCases} from '../../../src/packs/github/repository-names-cases.mjs';
import {unlistedReadCases} from '../../../src/packs/github/unlisted-read-cases.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const root = new URL('../../../', import.meta.url);
const read = (name, base = directory) => readFileSync(new URL(name, base));
const json = (name, base) => JSON.parse(read(name, base));

/** Names compared exactly, by path. `set` and `equals` tests compare no name. */
function exactNames(value, path = '') {
  if (value === null || typeof value !== 'object' || value.ignore_case) return [];
  if (value.setting === 'repository' && !Object.hasOwn(value, 'set')) return [path];
  return Object.entries(value).flatMap(([key, item]) => exactNames(item, `${path}/${key}`));
}
const withoutIgnoreCase = value => {
  if (Array.isArray(value)) return value.map(withoutIgnoreCase);
  if (value === null || typeof value !== 'object') return value;
  return value.ignore_case ?? Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutIgnoreCase(item)]));
};

/** Removes the opt-in read settings. What stays is how the pack decides while both are off. */
function withoutReadAccess({settings, preconditions, ...pack}) {
  const {read_repositories: list, read_all_repositories: all, ...kept} = settings;
  assert.ok(!list.required && list.default === undefined && all.default === false);
  const off = {read_repositories: {set: false}, read_all_repositories: {equals: false}};
  const isOff = ({setting, ...value}) => Object.hasOwn(off, setting) && JSON.stringify(value) === JSON.stringify(off[setting]);
  const active = preconditions.map(({when, ...gate}) => ({...gate, ...when && {when: when.filter(item => !isOff(item))}}))
    .filter(({when = []}) => !when.some(({setting}) => Object.hasOwn(off, setting)));
  return {...pack, settings: kept, preconditions: active};
}

test('0.11.29 changes only name comparisons, refusal text and opt-in reads', async () => {
  const pack = json('pack.yml');
  assert.deepEqual(pack, await repositoryNamesPack());
  assert.ok(exactNames(json('pack.yml', previous)).length > 0);
  assert.deepEqual(exactNames(pack), []);

  const old = json('pack.yml', previous);
  const restored = withoutReadAccess(withoutIgnoreCase(pack));
  for (const gate of restored.preconditions)
    if (Object.hasOwn(messages, gate.id)) gate.on_unmet.message = old.preconditions.find(({id}) => id === gate.id).on_unmet.message;
  restored.settings.repository.description = old.settings.repository.description;
  assert.deepEqual({...restored, version: old.version, engines: old.engines, capabilities: old.capabilities}, old);
  assert.deepEqual(pack.capabilities, [...old.capabilities, 'ignore-case-selectors-v1']);
  assert.equal(pack.engines.shield, shieldRange);

  assert.doesNotMatch(JSON.stringify(pack), /including letter case|exact OWNER\/REPO/);
  for (const {id, on_unmet} of pack.preconditions) assert.ok(Buffer.byteLength(on_unmet.message ?? '') <= 512, id);
  assert.equal(read('README.md').toString(), guide());
  for (const name of ['LICENSE', 'commands.json']) assert.deepEqual(read(name), read(name, previous), name);
  assert.equal(json('release.json', root).packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

test('Only letter-case refusals change among the retained cases', async () => {
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  assert.deepEqual(files.slice(-2).map(([, cases]) => cases), [repositoryNameCases, unlistedReadCases]);
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = files.slice(0, -2).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  assert.deepEqual(changed.sort(), nowAllowed.map(name => [name, 'deny', 'allow']).sort());
  const validate = schemaValidator(schema);
  for (const document of [json('pack.yml'), ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
});

// Local releases supply Shield 0.92.0 or later. CI runs the checks above.
test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(file => fileURLToPath(new URL(file, directory)));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files,
    {cwd: fileURLToPath(root)});
  assert.equal(count, files.reduce((total, file) => total + JSON.parse(readFileSync(file)).cases.length, 0));
});
