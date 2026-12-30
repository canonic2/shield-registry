// Checks shared by candidates that add `allow | ask` settings. Each builder
// names every rule and gate it changes, adds or removes. `listSettings` holds
// other settings, such as a list of hosts, that allow only what they name.
// `askByDefault` names settings for remote systems, which default to `ask`.
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {caseDocuments} from '../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from './pack-release.mjs';
import {publishedFixtures} from './published-baseline-fixtures.mjs';

const root = new URL('../', import.meta.url);
const baseline = new URL('packs/canonic/baseline/0.21.28/pack.yml', root);
const skip = !process.env.SHIELD_BINARY;
const ids = entries => entries.map(({id}) => id);

/** Entries keep their order and content, apart from the named ones. */
function assertEntries(before, after, {changed, added, removed = []}) {
  assert.deepEqual(ids(after), [...ids(before).filter(id => !removed.includes(id)), ...added]);
  const old = new Map(before.map(entry => [entry.id, JSON.stringify(entry)]));
  assert.deepEqual(after.filter(entry => old.has(entry.id) && old.get(entry.id) !== JSON.stringify(entry)).map(({id}) => id).sort(),
    [...changed].sort());
}

export function testActionSettings(builder) {
  const {directory, previous, settings, version} = builder;

  test('the candidate changes only the rules its settings need', async () => {
    const pack = await builder.buildPack();
    const old = json('pack.yml', previous);
    await assertRelease({directory, pack, guide: builder.guide(), files: await builder.caseFiles()});
    if (builder.commandIndex)
      assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await builder.commandIndex());

    assert.deepEqual(pack.settings, {...old.settings, ...settings, ...builder.listSettings});
    for (const [name, {type, values, default: fallback, setup}] of Object.entries(settings))
      assert.deepEqual([type, values, fallback, /^Let the agent .+\?$/.test(setup.question)], ['choice', ['allow', 'ask'], builder.askByDefault?.includes(name) ? 'ask' : 'allow', true], name);
    assertEntries(old.rules, pack.rules, {changed: builder.changedRules, added: builder.addedRules, removed: builder.removedRules});
    assertEntries(old.preconditions ?? [], pack.preconditions ?? [], {changed: builder.changedGates, added: builder.addedGates});
    for (const {id, on_unmet} of pack.preconditions ?? []) assert.ok(Buffer.byteLength(on_unmet.message ?? '') <= 512, id);
    const rest = ({version: _, settings: _s, rules, preconditions, capabilities, ...others}) => others;
    assert.deepEqual(rest(pack), {...rest(old), ...builder.packFields});
    const added = pack.capabilities.filter(name => !old.capabilities.includes(name));
    assert.deepEqual(added.filter(name => !['settings-v1', 'preconditions-v1', ...(builder.packFields?.code_variables ? ['code-variables-v1'] : []), ...builder.addedCapabilities ?? []].includes(name)), []);
    assert.notEqual(old.version, version);
  });

  test('only the named retained cases change, from Ask to Allow', async () => {
    const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
    const after = (await builder.caseFiles()).slice(0, -1).flatMap(([, {cases}]) => cases);
    const changed = before.flatMap((row, index) => {
      assert.deepEqual({...after[index], expected: row.expected}, row);
      return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
    });
    assert.deepEqual(changed.sort(), builder.nowAllowed.map(name => [name, 'ask', 'allow']).sort());
  });

  // Local releases supply Shield. CI runs the checks above.
  test('Shield decides every fixture', {skip}, t => assertShieldFixtures(directory, file => publishedFixtures(t, file)));

  test('the settings hold with Baseline installed', {skip}, () => {
    const folder = mkdtempSync(join(tmpdir(), 'action-settings-'));
    try {
      const file = join(folder, 'cases.json');
      const cases = builder.cases.cases.filter(({argv, input}) => argv || input?.kind === 'shell');
      writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
      const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file],
        {cwd: fileURLToPath(root), withPacks: [fileURLToPath(baseline)]});
      assert.equal(count, cases.length);
    } finally { rmSync(folder, {recursive: true, force: true}); }
  });
}
