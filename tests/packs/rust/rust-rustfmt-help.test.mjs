import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {
  addedRules, buildPack, cargoFallbackRules, caseFiles, commandIndex, directory,
  guide, nonPathCargoValues, nowAllowed, previous, rustfmtRoutes, version,
} from '../../../src/packs/rust/build-rustfmt-help.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('Rust 0.3.2 updates rustfmt help/skip_children and Cargo non-path option grammars cleanly', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  assert.equal(pack.version, version);

  const modified = new Set([
    ...rustfmtRoutes.flatMap(route => [`${route}rustfmt-files`, `${route}rustfmt-execution-overrides`]),
    'rustup-execution-overrides',
    'local-rustup-execution-overrides',
    ...cargoFallbackRules,
  ]);
  for (let i = 0; i < old.rules.length; i++) {
    if (!modified.has(old.rules[i].id)) {
      assert.deepEqual(pack.rules[i], old.rules[i], old.rules[i].id);
    }
  }
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), addedRules);

  for (const route of rustfmtRoutes) {
    const filesRule = pack.rules.find(rule => rule.id === `${route}rustfmt-files`);
    assert.ok(filesRule.conditions.arguments.values.some(v => v?.name === '--config' && v?.match === 'skip_children=true'));
    const overridesRule = pack.rules.find(rule => rule.id === `${route}rustfmt-execution-overrides`);
    assert.equal(overridesRule.conditions.arguments.except_options?.length, 1);
  }
  for (const id of ['rustup-execution-overrides', 'local-rustup-execution-overrides']) {
    const topRule = pack.rules.find(rule => rule.id === id);
    assert.equal(topRule.conditions.arguments.except_options?.length, 3, id);
  }
  for (const id of cargoFallbackRules) {
    const grammar = pack.rules.find(rule => rule.id === id).requirements.argument_paths.grammar;
    for (const option of nonPathCargoValues) {
      assert.ok(grammar.values.includes(option), `${id} missing ${option}`);
    }
  }
});

test('only rustfmt-inline-config-recommended changes in retained Rust fixtures', async () => {
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = (await caseFiles()).slice(0, -1).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  assert.deepEqual(changed.sort(), nowAllowed.map(name => [name, 'ask', 'allow']).sort());
});

test('Shield decides every Rust fixture', {skip}, () => assertShieldFixtures(directory));

test('Rust 0.3.2 rules hold with Baseline 0.21.33 installed', {skip}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(
    process.env.SHIELD_BINARY,
    fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))],
    {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
  );
  assert.equal(count, document.cases.length);
});
