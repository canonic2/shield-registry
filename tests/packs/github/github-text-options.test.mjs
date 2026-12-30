import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline} from '../../../src/packs/baseline/build-text-filters.mjs';
import {buildPack, caseFiles, cases, commandIndex, directory, guide, previous, version} from '../../../src/packs/github/build-text-options.mjs';
import {graphqlFileRules} from '../../../src/packs/github/graphql-file-guidance.mjs';
import {packDirectory} from '../../../src/packs/shared/build-selector-compaction.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only repository text options, account reads, GraphQL file guidance and named actionlint input change', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  const inventory = json('commands.json', previous);
  inventory.commands.find(command => command.name === 'gh').rule_ids.push(...graphqlFileRules);
  inventory.commands.find(command => command.name === 'actionlint').rule_ids.push('actionlint-named-stdin');
  assert.deepEqual(json('commands.json', directory), inventory);
  assert.deepEqual(JSON.parse(await commandIndex()), inventory);
  const old = json('pack.yml', previous);
  const named = pack.rules.find(rule => rule.id === 'actionlint-named-stdin');
  assert.ok(named);
  const paths = named.requirements.argument_paths;
  assert.deepEqual(paths.operand_indices, [0]);
  assert.deepEqual(paths.operands, old.rules.find(rule => rule.id === 'actionlint-check').requirements.argument_paths.operands);
  for (const id of graphqlFileRules) {
    const rule = pack.rules.find(entry => entry.id === id);
    assert.equal(rule.decision, 'ask');
    assert.match(rule.guidance.message, /cannot check a GraphQL query read from a file/i);
    assert.ok(rule.guidance.alternatives.some(alt => alt.includes("-f query='mutation")));
    old.rules.push(rule);
  }
  old.rules.push(named);
  old.capabilities.push('setting-regex-parts-v1', 'argument-path-indices-v1');
  const account = policy => policy.preconditions.find(gate => gate.id === 'cli-api-account-read');
  const branch = account(pack).requires_any.at(-1);
  const plainGet = old.preconditions.find(gate => gate.id === 'cli-api-target-read-list').requires_any.at(-1);
  assert.deepEqual({...branch.arguments, operands: plainGet.arguments.operands}, plainGet.arguments);
  assert.equal(branch.arguments.operands.max, 1);
  account(old).requires_any.push(branch);
  account(old).on_unmet.message = account(pack).on_unmet.message;
  const listSearch = policy => policy.preconditions.find(gate => gate.id === 'cli-list-search');
  listSearch(old).requires_any.push(listSearch(pack).requires_any.at(-1));
  listSearch(old).on_unmet.message = listSearch(pack).on_unmet.message;
  const unchanged = policy => policy.preconditions.filter(gate => !['cli-repository', 'cli-repository-required', 'cli-repository-text'].includes(gate.id));
  assert.deepEqual({...pack, preconditions: unchanged(pack)}, {...old, version, preconditions: unchanged(old)});
  const listed = pack.preconditions.find(gate => gate.id === 'cli-repository');
  const required = pack.preconditions.find(gate => gate.id === 'cli-repository-required');
  assert.deepEqual(listed.conditions.arguments, required.requires_any[0].arguments);
  const short = pack.preconditions.find(gate => gate.id === 'cli-repository-text');
  assert.deepEqual(required.requires_any.at(-1), short.requires_any[1]);
  assert.deepEqual(listed.requires_any.at(-1), short.requires_any[1]);
  assert.deepEqual(short.requires_any[1].arguments.leading.values, listed.requires_any[0].arguments.values.slice(0, 2));
});

test('Shield decides every GitHub fixture', {skip}, () => assertShieldFixtures(directory));

test('a Git workflow can be piped into actionlint with its name', {skip}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, '0.21.31'],
    ['git', packDirectory('git', '0.15.1'), '0.15.1'], ['github', directory, version]]);
  const pipeline = 'git show HEAD:.github/workflows/ci.yml | actionlint -stdin-filename .github/workflows/ci.yml';
  assert.equal(decide(pipeline + ' -').decision, 'allow');
  assert.equal(decide(pipeline + ' -shellcheck=./other -').decision, 'ask');
});

test('repository checks also apply to quoted text with Baseline installed', {skip}, async () => {
  const [file] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))], {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]});
  assert.equal(count, cases.cases.length);
});

test('the hook explains why gh api graphql from a file asks and offers the inline form', {skip: skip || process.platform === 'win32'}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, '0.21.31'], ['github', directory, version]]);
  for (const command of [
    'gh api graphql --input resolve.json',
    'gh api graphql -F query=@resolve.graphql',
    'gh api -X POST graphql --input resolve.json',
  ]) {
    const review = decide(command);
    assert.equal(review.decision, 'ask');
    assert.match(`${review.reason} ${review.context}`, /from a file.*-f query=/s);
  }
  const inline = `gh api graphql -f query='mutation { resolveReviewThread(input: {threadId: "PRRT_1"}) { thread { isResolved } } }'`;
  assert.equal(decide(inline).decision, 'allow');
});
