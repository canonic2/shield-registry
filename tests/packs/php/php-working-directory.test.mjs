import assert from 'node:assert/strict';
import {mkdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-find-deletions.mjs';
import {buildPack, caseFiles, commandIndex, directory, guide, previous, version} from '../../../src/packs/php/build-working-directory.mjs';
import {rollbackRules} from '../../../src/packs/php/migration-rollbacks.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only Composer folder handling and migration rollbacks change in PHP 0.3.1', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.deepEqual(json('commands.json', directory), JSON.parse(await commandIndex()));
  const old = json('pack.yml', previous);
  const changed = ['composer-working-dir', 'composer-outside-path', 'composer-review',
    'composer-global', 'composer-self-update', 'composer-exec', 'composer-add-package',
    'php-destructive-artisan', 'artisan-destructive-artisan', 'sail-destructive-artisan',
    'php-production', 'artisan-production', 'sail-production', ...rollbackRules];
  const unchanged = policy => policy.rules.filter(rule => !changed.includes(rule.id));
  assert.deepEqual({...pack, rules: unchanged(pack)}, {...old, version,
    capabilities: [...old.capabilities, 'directory-options-v1', 'prefix-leading-v1', 'preconditions-v1', 'interleaved-leading-v1'],
    settings: {...old.settings, migration_rollbacks: pack.settings.migration_rollbacks},
    preconditions: pack.preconditions, directory_options: pack.directory_options, rules: unchanged(old)});
});

test('Shield decides every PHP fixture', {skip}, () => assertShieldFixtures(directory));

test('Composer checks the selected write folder and resolves file arguments there', {skip: skip || process.platform === 'win32'}, t => {
  const reference = fileURLToPath(new URL('../../../docs', import.meta.url));
  const {project, scratch, home, decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['php', directory, version]],
    {readFolders: [reference]});
  const app = join(project, 'app');
  const sibling = join(scratch, 'other checkout');
  for (const folder of [app, sibling]) mkdirSync(folder);
  writeFileSync(join(project, 'file'), '');
  symlinkSync(home, join(project, 'outside'));
  symlinkSync(home, join(app, 'external'));
  symlinkSync('loop', join(project, 'loop'));
  const update = 'update vendor/package --no-install --no-scripts --dry-run';
  for (const option of ['--working-dir=app', '-d app', `--working-dir="${sibling}"`, `-d "${sibling}"`]) {
    assert.equal(decide(`composer ${option} ${update}`).decision, 'allow', option);
    assert.equal(decide(`composer ${option} exec -- cat file`).decision, 'ask', option);
  }
  assert.equal(decide('composer -d app show ../file').decision, 'allow');
  assert.equal(decide('composer -d app show external/file').decision, 'ask');
  assert.equal(decide('composer --working-dir=.shield install').decision, 'deny');
  for (const folder of ['file', 'outside', 'loop', home, reference]) {
    assert.equal(decide(`composer --working-dir="${folder}" install`).decision, 'ask', folder);
  }
});
