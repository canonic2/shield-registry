import assert from 'node:assert/strict';
import {mkdirSync, readFileSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-find-deletions.mjs';
import {buildPack, caseFiles, commandIndex, directory, guide, previous, version} from '../../../src/packs/ssh/build-local-lists.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only local rsync gains list and preview rules', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, guide, files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  assert.deepEqual(pack.rules.splice(-2).map(rule => rule.id), ['rsync-local-preview', 'rsync-local-list']);
  assert.equal(pack.preconditions.pop().id, 'rsync-list-destination');
  delete pack.rules.find(rule => rule.id === 'rsync-local').conditions.arguments.forbid;
  assert.deepEqual({...pack, version: '0.3.0'}, json('pack.yml', previous));
});

test('Shield decides all SSH fixtures', {skip}, () => assertShieldFixtures(directory));

test('local lists respect real read and write roots with Baseline installed', {skip: skip || process.platform === 'win32'}, t => {
  const reference = fileURLToPath(new URL('../../../docs', import.meta.url));
  const {scratch, project, decide, home} = scratchpad(t, [['baseline', baseline, baselineVersion], ['ssh', directory, version]],
    {readFolders: [reference]});
  const list = join(scratch, 'files.txt');
  const source = join(scratch, 'source');
  const destination = join(project, 'destination');
  for (const folder of [source, destination]) mkdirSync(folder);
  writeFileSync(list, 'example.txt\n');
  symlinkSync(home, join(project, 'outside'));
  for (const [args, expected] of [
    [`-anc --itemize-changes --files-from=${list} ${source}/ ${destination}/`, 'allow'],
    [`-ac --files-from ${list} ${source}/ ${destination}/`, 'allow'],
    [`-an --files-from=${list} ${source}/ ${reference}/`, 'allow'],
    [`--dry-run --files-from=${list} ${source}/ ${reference}/`, 'allow'],
    [`-an ${source}/ ${reference}/`, 'allow'],
    [`-a --files-from=${list} ${reference}/ ${destination}/`, 'allow'],
    [`-a --files-from=${list} ${source}/ ${reference}/`, 'ask'],
    [`-a --exclude=-n --files-from=${list} ${source}/ ${reference}/`, 'ask'],
    [`-an --files-from=outside/list ${source}/ ${destination}/`, 'ask'],
    [`-an --files-from=${list} outside/ ${destination}/`, 'ask'],
    [`-a --files-from=${list} ${source}/ outside/`, 'ask'],
  ]) {
    const result = decide(`rsync ${args}`);
    assert.equal(result.decision, expected, `${args} ${JSON.stringify(result)}`);
  }
});
