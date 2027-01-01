import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {
  addedRuleId, buildPack, caseFiles, directory, guide, previous, settings, version,
} from '../../../src/packs/git/build-fast-import-pipeline.mjs';
import {shell} from '../../../src/packs/shared/allow-by-default.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;
const git = (cwd, ...args) => {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: {...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1'},
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
};

test('Git 0.15.3 adds fast_import_pipelines and fast-import-local-pipeline only', async () => {
  const pack = await buildPack();
  const old = json('pack.yml', previous);
  await assertRelease({
    directory,
    pack,
    guide: guide(),
    files: await caseFiles(),
  });
  assert.equal(pack.version, version);
  assert.equal(pack.engines.shield, '>=0.98.0, <1.0.0');
  assert.deepEqual(pack.settings, {...old.settings, ...settings});
  assert.deepEqual(pack.rules.slice(0, old.rules.length), old.rules);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), [addedRuleId]);
  assert.ok(pack.capabilities.includes('git-fast-import-pipeline-v1'));
});

test('Shield decides every Git fixture', {skip}, () => assertShieldFixtures(directory));

test('Shield verifies local git fast-export | git fast-import pipelines against real repositories', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'git-fast-import-')));
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'git-fast-import-outside-')));
  try {
    git(root, 'init', '-b', 'main');
    git(root, 'config', 'user.email', 'test@example.com');
    git(root, 'config', 'user.name', 'Test');
    writeFileSync(join(root, 'README.md'), 'hello\n');
    git(root, 'add', 'README.md');
    git(root, 'commit', '-m', 'init');

    mkdirSync(join(root, 'target'), {recursive: true});
    git(root, 'init', '--bare', 'target/converted.git');
    git(outside, 'init', '--bare', 'outside.git');

    const issuePipeline = 'git fast-export --signed-commits=verbatim --use-done-feature --branches --tags | git -C target/converted.git fast-import --done --quiet';
    const outsidePipeline = `git fast-export --all | git -C ${join(outside, 'outside.git')} fast-import --done --quiet`;
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({
      schema_version: 2,
      cases: [
        {name: 'issue-153-default', ...shell(issuePipeline), expected: 'allow'},
        {name: 'issue-153-allow', ...shell(issuePipeline), settings: {fast_import_pipelines: 'allow'}, expected: 'allow'},
        {name: 'issue-153-ask', ...shell(issuePipeline), settings: {fast_import_pipelines: 'ask'}, expected: 'ask'},
        {name: 'stats-pipeline', ...shell('git fast-export --all | git -C target/converted.git fast-import --done --quiet --stats'), expected: 'allow'},
        {name: 'standalone-fast-import', ...shell('git -C target/converted.git fast-import --done --quiet'), expected: 'ask'},
        {name: 'project-git-destination', ...shell('git fast-export --all | git fast-import --done --quiet'), expected: 'ask'},
        {name: 'force-flag', ...shell('git fast-export --all | git -C target/converted.git fast-import --force --done --quiet'), expected: 'ask'},
        {name: 'unsafe-features', ...shell('git fast-export --all | git -C target/converted.git fast-import --allow-unsafe-features --done'), expected: 'ask'},
        {name: 'producer-marks', ...shell('git fast-export --export-marks=marks --all | git -C target/converted.git fast-import --done'), expected: 'ask'},
        {name: 'producer-config-override', ...shell('git -c core.pager=cat fast-export --all | git -C target/converted.git fast-import --done'), expected: 'ask'},
        {name: 'outside-destination', ...shell(outsidePipeline), expected: 'ask'},
      ],
    }));
    const {count} = runShieldFixtures(
      process.env.SHIELD_BINARY,
      fileURLToPath(new URL('pack.yml', directory)),
      [file],
      {cwd: root},
    );
    assert.equal(count, 11);
  } finally {
    rmSync(root, {recursive: true, force: true});
    rmSync(outside, {recursive: true, force: true});
  }
});
