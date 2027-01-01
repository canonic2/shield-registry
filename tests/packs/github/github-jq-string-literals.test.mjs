import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline} from '../../../src/packs/baseline/build-shell-scripts.mjs';
import {
  buildPack, caseFiles, changedGate, commandIndex, directory, groupedPhraseAdvice, groupedPhraseSearch,
  guide, nowAllowedDeny, oldEnvRegex, previous, safeJqRegex, version,
} from '../../../src/packs/github/build-jq-string-literals.mjs';
import {blockedByEndpoint, blockedByItemEndpoint, issueDependencyRules} from '../../../src/packs/github/issue-dependencies.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('GitHub 0.11.35 updates --jq/-q selectors, cli-list-search grouped phrases and blocked_by API writes', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  const expectedInventory = json('commands.json', previous);
  expectedInventory.commands.find(command => command.name === 'gh').rule_ids.push(...issueDependencyRules);
  assert.deepEqual(json('commands.json', directory), expectedInventory);
  assert.deepEqual(JSON.parse(await commandIndex()), expectedInventory);
  assert.ok(statSync(new URL('pack.yml', directory)).size <= 1_048_576);
  assert.equal(pack.version, version);

  let jqNew = 0;
  let jqOld = 0;
  let tplOld = 0;
  const walk = node => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.name === '-q' || node.name === '--jq') {
      if (node.match?.regex === safeJqRegex) jqNew++;
      if (node.match?.not?.regex === oldEnvRegex) jqOld++;
    }
    if ((node.name === '-t' || node.name === '--template') && node.match?.not?.regex === oldEnvRegex) {
      tplOld++;
    }
    Object.values(node).forEach(walk);
  };
  walk(pack.rules);
  walk(pack.preconditions);
  assert.equal(jqNew, 88);
  assert.equal(jqOld, 0);
  assert.equal(tplOld, 86);

  const gate = pack.preconditions.find(entry => entry.id === changedGate);
  assert.equal(gate.requires_any.length, 2);
  const pattern = groupedPhraseSearch();
  assert.ok(Buffer.byteLength(pattern) <= 4096);
  for (const option of gate.requires_any[1].arguments.values) {
    assert.deepEqual(option.match, {regex: pattern});
  }
  assert.equal(gate.on_unmet.message, groupedPhraseAdvice);
  assert.ok(Buffer.byteLength(gate.on_unmet.message) <= 512);

  const addDep = pack.rules.find(entry => entry.id === 'api-issue-dependency-add');
  const removeDep = pack.rules.find(entry => entry.id === 'api-issue-dependency-remove');
  assert.ok(addDep && removeDep);
  assert.equal(addDep.decision, 'allow');
  assert.equal(removeDep.decision, 'allow');
  assert.equal(addDep.when, undefined);
  assert.equal(removeDep.when, undefined);
  assert.equal(addDep.conditions.arguments.operands.match.regex, blockedByEndpoint);
  assert.equal(removeDep.conditions.arguments.operands.match.regex, blockedByItemEndpoint);
  assert.deepEqual(addDep.conditions.arguments.require_any, ['-F', '--field', '-f', '--raw-field']);
  assert.deepEqual(removeDep.conditions.arguments.require_any, ['-X', '--method']);
  for (const field of ['-F', '--field', '-f', '--raw-field']) {
    assert.deepEqual(addDep.conditions.arguments.values.find(option => option.name === field), {name: field, match: {regex: 'issue_id=[1-9][0-9]*'}});
    assert.equal(removeDep.conditions.arguments.values.find(option => option.name === field), undefined);
  }
  for (const rule of [addDep, removeDep]) {
    const names = rule.conditions.arguments.values.map(option => typeof option === 'string' ? option : option.name);
    assert.ok(!names.includes('-H') && !names.includes('--header') && !names.includes('--input'), rule.id);
    assert.deepEqual(rule.conditions.arguments.values.find(option => option.name === '--hostname'), {name: '--hostname', match: 'github.com'});
  }
});

test('only the named grouped-phrase cases change in retained GitHub fixtures', async () => {
  const before = (await caseDocuments(previous)).flatMap(({cases}) => cases);
  const after = (await caseFiles()).slice(0, -1).flatMap(([, {cases}]) => cases);
  const changed = before.flatMap((row, index) => {
    assert.deepEqual({...after[index], expected: row.expected}, row);
    return after[index].expected === row.expected ? [] : [[row.name, row.expected, after[index].expected]];
  });
  assert.deepEqual(changed.sort(), nowAllowedDeny.map(name => [name, 'deny', 'allow']).sort());
});

test('Shield admits GitHub 0.11.35 and decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('GitHub 0.11.35 changes hold with Baseline 0.21.33 installed', {skip}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(
    process.env.SHIELD_BINARY,
    fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))],
    {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]},
  );
  assert.equal(count, document.cases.length);
});
