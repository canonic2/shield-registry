import assert from 'node:assert/strict';
import {mkdirSync, writeFileSync} from 'node:fs';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {buildPack, caseFiles, directory, guide, previous, version} from '../../../src/packs/workbench/build-capture-guidance.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('Workbench documents the saved copy without changing permissions', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, guide, files: await caseFiles()});
  assert.deepEqual({...pack, version: '0.5.1'}, json('pack.yml', previous));
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
});

test('Shield decides all Workbench fixtures', {skip}, () => assertShieldFixtures(directory));

test('a refused capture read points to --save and the project copy is readable', {skip: skip || process.platform === 'win32'}, t => {
  const {project, home, request} = scratchpad(t, [['baseline', baseline, baselineVersion], ['workbench', directory, version]]);
  const capture = '.canonic-workbench/projects/demo/captures/home.png';
  const file = join(home, capture);
  const saved = join(project, '.canonic/.handoffs/home.png');
  const approved = join(project, capture);
  const metadata = join(home, '.canonic-workbench/projects/demo/state.json');
  const other = join(home, 'captures/home.png');
  for (const path of [file, saved, approved, metadata, other]) {
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, 'fixture');
  }
  const read = file_path => request('Read', {file_path});
  const denied = read(file);
  assert.equal(denied.decision, 'deny');
  assert.match(denied.context, /--save.*\.canonic\/\.handoffs/);
  for (const path of [metadata, other]) {
    const result = read(path);
    assert.equal(result.decision, 'deny');
    assert.match(result.context, /outside the location required.*For a Workbench screenshot,/);
  }
  for (const path of [saved, approved]) assert.equal(read(path).decision, 'allow');
  const write = request('Write', {file_path: file, content: 'example'});
  assert.equal(write.decision, 'deny');
  assert.doesNotMatch(write.context, /--save/);
});
