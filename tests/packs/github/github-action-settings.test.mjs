import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {actionsNowAllowed, actionSettingCases} from '../../../src/packs/github/action-setting-cases.mjs';
import {addedGates, addedRules, describeActions, settingDeclarations, withoutProfileText} from '../../../src/packs/github/action-settings.mjs';
import {actionSettingsPack, caseFiles, commandIndex, directory, guide, previous, version}
  from '../../../src/packs/github/build-action-settings.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {caseFileNames} from '../../../src/validation/fixture-files.mjs';
import {schema} from '../../../src/validation/policy-schema.mjs';
import {schemaValidator} from '../../../src/validation/schema-validation.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const root = new URL('../../../', import.meta.url);
const read = (name, base = directory) => readFileSync(new URL(name, base));
const json = (name, base) => JSON.parse(read(name, base));

/** Restores the unconditional merge, review and release Asks and removes what the settings added. */
function withoutActionSettings({settings, preconditions, rules, ...pack}, old) {
  const kept = {...settings};
  for (const [name, declaration] of Object.entries(settingDeclarations)) {
    assert.deepEqual(settings[name], declaration);
    assert.deepEqual([declaration.values, declaration.default], [['allow', 'ask'], 'allow']);
    delete kept[name];
  }
  for (const id of addedGates) assert.equal(preconditions.find(gate => gate.id === id).on_unmet.decision, 'ask', id);
  const before = id => old.rules.find(rule => rule.id === id);
  const added = [...addedRules, 'mcp-merge_pull_request', 'mcp-merge_pull_request-review'];
  const reviewed = {'pr-merge': 'pull_request_merges', 'review-pr-merge': 'pull_request_merges',
    'review-pull-reviews': 'pull_request_reviews', 'repository-pull-review-submit': 'pull_request_reviews', 'review-releases': 'releases'};
  const restored = rules.filter(({id}) => !added.includes(id)).map(rule => {
    const original = before(rule.id);
    if (Object.hasOwn(reviewed, rule.id)) {
      assert.deepEqual([rule.decision, rule.when], ['ask', [...original.when ?? [], {setting: reviewed[rule.id], equals: 'ask'}]], rule.id);
      if (rule.id === 'review-releases')
        assert.deepEqual(rule.conditions.arguments.values, ['release', {one_of: ['create', 'new', 'edit', 'upload']}]);
      else assert.deepEqual(rule.conditions, original.conditions, rule.id);
      return original;
    }
    if (rule.id === 'run-download') {
      assert.deepEqual({...rule, decision: original.decision, reason: original.reason}, original);
      assert.equal(rule.on_unmet.decision, 'deny');
      return original;
    }
    if (rule.id === 'mcp-create_or_update_file') {
      assert.deepEqual([...rule.conditions.tool.one_of, 'merge_pull_request'].sort(), [...original.conditions.tool.one_of].sort());
      return original;
    }
    return rule;
  });
  return {...pack, settings: kept, preconditions: preconditions.filter(({id}) => !addedGates.includes(id)), rules: restored};
}

test('0.11.30 changes only the action settings, artifact downloads and old profile text', async () => {
  const pack = json('pack.yml');
  const old = json('pack.yml', previous);
  assert.deepEqual(pack, await actionSettingsPack());
  assert.doesNotMatch(JSON.stringify(pack), /\b(?:Loose|Recommended|Strict)\b/);
  assert.equal(pack.description, describeActions(old.description));
  assert.deepEqual(withoutProfileText({...withoutActionSettings(pack, old), version: old.version, description: old.description}),
    withoutProfileText(old));
  for (const {id, on_unmet} of pack.preconditions) assert.ok(Buffer.byteLength(on_unmet.message ?? '') <= 512, id);
  assert.equal(read('README.md').toString(), guide());
  assert.deepEqual(read('LICENSE'), read('LICENSE', previous));
  assert.deepEqual(json('commands.json'), await commandIndex());
  assert.equal(json('release.json', root).packs.filter(entry => entry === `packs/canonic/github/${version}/pack.yml`).length, 1);
});

test('Only merges, reviews, releases and artifact downloads change among the retained cases', async () => {
  const files = await caseFiles();
  assert.deepEqual(await caseFileNames(directory), files.map(([name]) => name));
  for (const [name, document] of files) assert.deepEqual(json(name), document, name);
  assert.deepEqual(files.at(-1)[1], actionSettingCases);
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = files.slice(0, -1).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  assert.deepEqual(changed.sort(), actionsNowAllowed.map(name => [name, 'ask', 'allow']).sort());
  const validate = schemaValidator(schema);
  for (const document of [json('pack.yml'), ...files.map(([, cases]) => cases)])
    assert.equal(validate(document), true, JSON.stringify(validate.errors));
});

// Baseline also reviews gh, so the defaults must hold with both packs installed.
test('Merges, reviews and releases follow their settings beside Baseline', {skip: !process.env.SHIELD_BINARY}, () => {
  const folder = mkdtempSync(join(tmpdir(), 'github-action-settings-'));
  try {
    const file = join(folder, 'cases.json');
    const cases = actionSettingCases.cases.filter(({argv}) => argv);
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file],
      {cwd: fileURLToPath(root), withPacks: [fileURLToPath(new URL('packs/canonic/baseline/0.21.27/pack.yml', root))]});
    assert.equal(count, cases.length);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});

// Local releases supply Shield 0.92.0 or later. CI runs the checks above.
test('Shield admits the candidate and decides every fixture', {skip: !process.env.SHIELD_BINARY}, async () => {
  const files = (await caseFileNames(directory)).map(file => fileURLToPath(new URL(file, directory)));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), files,
    {cwd: fileURLToPath(root)});
  assert.equal(count, files.reduce((total, file) => total + JSON.parse(readFileSync(file)).cases.length, 0));
});
