// The requests reported in issues #125 to #129, through the agent hook.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-find-deletions.mjs';
import {directory as git, version as gitVersion} from '../../../src/packs/git/build-approved-repositories.mjs';
import {directory as node, version as nodeVersion} from '../../../src/packs/node/build-commitlint-folder.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

// A folder outside the temporary folders and the fixture project.
const outside = fileURLToPath(new URL('../../../scripts', import.meta.url));
const skip = !process.env.SHIELD_BINARY || process.platform === 'win32';

test('Baseline, Git and Node decide the folders a command names', {skip}, t => {
  const {project, scratch, decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['git', git, gitVersion], ['node', node, nodeVersion]]);
  for (const folder of [join(project, 'docs'), join(project, '.gate/worktrees/task-a'), join(project, 'app'), join(scratch, 'tree')])
    mkdirSync(folder, {recursive: true});
  writeFileSync(join(project, 'docs/acme.txt'), 'acme\n');
  symlinkSync(outside, join(scratch, 'link'));
  const run = (...args) => {
    const result = spawnSync('git', ['-C', join(project, 'app'), '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {encoding: 'utf8'});
    assert.equal(result.status, 0, result.stderr);
  };
  run('init', '-q');
  run('commit', '-q', '--allow-empty', '-m', 'Initial commit');
  run('worktree', 'add', '-q', '--detach', join(scratch, 'feature'));

  const rows = [
    [`tar -xf ${scratch}/tree.tar -C ${scratch}/tree`, 'allow'],
    [`tar -xf ${scratch}/tree.tar -C ${outside}`, 'ask'],
    [`tar -xPf ${scratch}/tree.tar -C ${scratch}/tree`, 'ask'],
    [`tar -xf ${scratch}/tree.tar -C ${scratch}/tree --to-command=touch`, 'deny'],
    [`tar -xf ${scratch}/tree.tar -C ${scratch}/tree -I touch`, 'deny'],
    [`echo "fix(acme): Example subject" | yarn --cwd ${project}/.gate/worktrees/task-a commitlint`, 'allow'],
    [`yarn --cwd ${outside} commitlint`, 'ask'],
    [`find ${scratch} -mindepth 1 -delete`, 'allow'],
    [`find ${scratch}/link/ -mindepth 1 -delete`, 'ask'],
    [`find ${outside} -mindepth 1 -delete`, 'ask'],
    [`cd ${scratch}/feature && git --git-dir=.git archive -o ${scratch}/source.tar HEAD`, 'allow'],
    [`cd ${scratch}/feature && git --git-dir=.git log --oneline`, 'allow'],
    [`cd ${scratch}/feature && git --git-dir=.git archive -o ${outside}/source.tar HEAD`, 'ask'],
  ];
  const unexpected = rows.map(([command, expected]) => ({command, expected, ...decide(command)}))
    .filter(({expected, decision}) => decision !== expected);
  assert.deepEqual(unexpected, []);
});

// Without advice from a rule, the hook returns the request to the agent with
// Shield's own, instead of asking the person.
test('the agent learns which part Shield could not resolve', {skip}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, baselineVersion]]);
  for (const [command, part] of [
    ['wc -l $(find docs -type f)', '`$(find docs -type f)`'],
    ['cat $ACME_FILE', '`$ACME_FILE`'],
    ['find $ACME_FOLDER -type f', '`$ACME_FOLDER`'],
  ]) {
    const {decision, reason, context} = decide(command);
    assert.equal(decision, 'deny', command);
    assert.match(reason, /rewrite needed/, command);
    assert.ok(context.includes(`\`${command}\``) && context.includes(part), context);
    assert.doesNotMatch(context, /rotat/, command);
  }
  for (const [command, advice] of [['tail -F docs/acme.log', /tail -n 100/], [`find ${outside} -delete`, /approved write folder/]]) {
    const {decision, reason} = decide(command);
    assert.equal(decision, 'ask', command);
    assert.match(reason, advice, command);
  }
});
