import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import * as builder from '../../../src/packs/git/build-approved-repositories.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {testActionSettings} from '../../../test-support/action-settings.mjs';

testActionSettings(builder);

const git = (cwd, ...args) => {
  const result = spawnSync('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {cwd, encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
};

// A sibling worktree can't be approved in a fixture, so these worktrees are in
// the project. Their Git files lead to a repository inside it or outside it.
test('Shield follows a linked worktree to its repository', {skip: !process.env.SHIELD_BINARY}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'git-repositories-')));
  try {
    const project = join(root, 'project');
    for (const [repository, worktree] of [['project/repo', 'project/feature'], ['outside/repo', 'project/external']]) {
      mkdirSync(join(root, repository), {recursive: true});
      git(join(root, repository), 'init', '-q');
      git(join(root, repository), 'commit', '-q', '--allow-empty', '-m', 'Initial commit');
      git(join(root, repository), 'worktree', 'add', '-q', '--detach', join(root, worktree));
    }
    const cases = [
      ['git --git-dir=feature/.git archive -o acme.tar HEAD', 'allow'],
      ['git --git-dir=feature/.git log --oneline', 'allow'],
      ['git --git-dir=feature/.git archive -o ../acme.tar HEAD', 'ask'],
      ['git --git-dir=external/.git archive -o acme.tar HEAD', 'ask'],
      ['git --git-dir=external/.git log --oneline', 'ask'],
      ['git --git-dir=../outside/repo/.git archive -o acme.tar HEAD', 'ask'],
    ].map(([command, expected], index) => ({name: `worktree-${index}`, argv: command.split(' '), expected}));
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    assert.equal(runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', builder.directory)), [file], {cwd: project}).count, cases.length);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
