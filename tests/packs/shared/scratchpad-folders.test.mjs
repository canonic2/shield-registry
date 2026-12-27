// The requests reported in issues #125 to #139, through the agent hook. Shell
// scripts (#138) ask until Shield can trust them.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdirSync, symlinkSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-find-deletions.mjs';
import {directory as git, version as gitVersion} from '../../../src/packs/git/build-approved-repositories.mjs';
import {directory as node, version as nodeVersion} from '../../../src/packs/node/build-commitlint-folder.mjs';
import {directory as sqlite, version as sqliteVersion} from '../../../src/packs/sqlite/build-leading-comments.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

// A folder outside the temporary folders and the fixture project.
const outside = fileURLToPath(new URL('../../../scripts', import.meta.url));
const skip = !process.env.SHIELD_BINARY || process.platform === 'win32';

test('Baseline, Git, Node and SQLite decide the files and folders a command names', {skip}, t => {
  const {project, scratch, decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['git', git, gitVersion], ['node', node, nodeVersion], ['sqlite', sqlite, sqliteVersion]]);
  for (const folder of [join(project, 'docs'), join(project, 'src/nested'), join(project, 'target/demo'), join(project, '.gate/worktrees/task-a'), join(project, 'app'), join(scratch, 'tree')])
    mkdirSync(folder, {recursive: true});
  for (const file of ['docs/acme.txt', 'src/index.ts', 'src/nested/a.ts', 'package.json', 'tsconfig.json', 'report.sql', 'example.sqlite3'])
    writeFileSync(join(project, file), 'acme\n');
  symlinkSync(outside, join(scratch, 'link'));
  symlinkSync(outside, join(project, 'src/link'));
  const run = (...args) => {
    const result = spawnSync('git', ['-C', join(project, 'app'), '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], {encoding: 'utf8'});
    assert.equal(result.status, 0, result.stderr);
  };
  run('init', '-q');
  run('commit', '-q', '--allow-empty', '-m', 'Initial commit');
  run('worktree', 'add', '-q', '--detach', join(scratch, 'feature'));
  writeFileSync(join(scratch, 'feature/package.json'), 'acme\n');
  const patch = 'git diff --no-index --no-ext-diff --no-textconv --';
  const report = 'sqlite3 -readonly -header -csv example.sqlite3';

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
    ['diff package.json tsconfig.json --brief', 'allow'],
    [`diff package.json ${outside}/build-pack.mjs --brief`, 'ask'],
    ['yarn oxfmt --stdin-filepath src/index.ts < src/index.ts', 'allow'],
    ['yarn oxfmt --stdin-filepath src/index.ts < src/index.ts | diff src/index.ts -', 'allow'],
    [`yarn oxfmt --stdin-filepath src/index.ts < src/index.ts > ${outside}/acme.ts`, 'deny'],
    [`${report} '.read report.sql'`, 'allow'],
    [`${report} '-- report\nSELECT 1;'`, 'allow'],
    [`${report} < report.sql`, 'ask'],
    ['cp -R src target/demo/', 'allow'],
    [`cp -R src ${scratch}/`, 'allow'],
    [`cp -R src ${scratch}/feature/`, 'allow'],
    [`cp -R src ${outside}/`, 'ask'],
    [`cp -R src ${scratch}/link/`, 'ask'],
    [`${patch} package.json tsconfig.json`, 'allow'],
    [`${patch} package.json ${scratch}/feature/package.json`, 'allow'],
    [`${patch} package.json ${outside}/build-pack.mjs`, 'ask'],
    ["perl -pi -e 's/one/two/' src/index.ts", 'allow'],
    ["perl -0pi -e 's/one\\n/two\\n/; s/x/y/g' src/index.ts", 'allow'],
    [`perl -pi -e 's/one/two/' ${scratch}/feature/package.json`, 'allow'],
    [`perl -pi -e 's/one/two/' ${scratch}/link/build-pack.mjs`, 'ask'],
    [`perl -pi -e 's/one/two/' ${outside}/build-pack.mjs`, 'ask'],
    ["PERL5OPT=-MAcme perl -pi -e 's/one/two/' src/index.ts", 'ask'],
    ["perl -pi -e 's/one/`acme`/e' src/index.ts", 'ask'],
    ["perl -e 'print 1'", 'ask'],
    ['yarn eslint "src/{nested,other}/**/*.ts"', 'allow'],
    ['yarn eslint "src/nested/**/*.ts"', 'allow'],
    ["yarn eslint --rule 'quotes: [2, double]' src/nested", 'allow'],
    // This project is in a temporary folder, which is an approved folder too.
    ['yarn eslint "**/*.ts"', 'ask'],
    ['yarn eslint "{src,docs}/**"', 'ask'],
    [`yarn eslint "${project}/**/*.ts"`, 'ask'],
    ['cd src && yarn eslint "../**/*.ts"', 'ask'],
    ['yarn eslint "src/{nested,../../other}/**"', 'ask'],
    [`yarn eslint "${outside}/**/*.mjs"`, 'ask'],
    ['yarn eslint "src/link/**/*.ts"', 'ask'],
    ['yarn knip --include exports,types --include-entry-exports --reporter compact', 'allow'],
    ['yarn knip --reporter ./docs/acme.js', 'ask'],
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
