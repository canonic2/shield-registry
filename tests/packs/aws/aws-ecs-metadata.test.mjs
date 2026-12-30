import assert from 'node:assert/strict';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {buildPack, caseFiles, commandIndex, directory, guide, previous, version} from '../../../src/packs/aws/build-ecs-metadata.mjs';
import {directory as baseline} from '../../../src/packs/baseline/build-text-filters.mjs';
import {caseDocuments} from '../../../src/packs/shared/build-format-2.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;
test('only two ECS metadata rules are added to AWS 0.4.1', async () => {
  const pack = await buildPack();
  const files = await caseFiles();
  await assertRelease({directory, pack, files, guide});
  assert.deepEqual(files.slice(0, -1).map(([, document]) => document), await caseDocuments(previous));
  assert.deepEqual({...pack, rules: pack.rules.slice(0, -2)}, {...json('pack.yml', previous), version});
  const ids = ['ecs-describe-tasks-metadata', 'ecs-describe-task-definition-metadata'];
  assert.deepEqual(pack.rules.slice(-2).map(rule => rule.id), ids);
  const index = json('commands.json', previous);
  index.commands.find(command => command.name === 'aws').rule_ids.push(...ids);
  assert.deepEqual(json('commands.json', directory), index);
  assert.deepEqual(JSON.parse(await commandIndex()), index);
});

test('Shield decides every AWS fixture', {skip}, () => assertShieldFixtures(directory));

test('ECS query boundaries also hold with Baseline installed', {skip}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))], {withPacks: [fileURLToPath(new URL('pack.yml', baseline))]});
  assert.equal(count, document.cases.length);
});
