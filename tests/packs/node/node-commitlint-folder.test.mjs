import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedRules, caseFiles, changedRules, commandIndex, commitlintFolderCases, commitlintFolderPack, directory, guide, pipedMessageCase, previous} from '../../../src/packs/node/build-commitlint-folder.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;
const root = new URL('../../../', import.meta.url);

/** Checks cases with Baseline installed, as projects have it. */
function assertWithBaseline(folder, cwd, cases) {
  const file = join(folder, 'cases.json');
  writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file],
    {cwd, withPacks: [fileURLToPath(new URL('packs/canonic/baseline/0.21.30/pack.yml', root))]});
  assert.equal(count, cases.length);
}

test('the candidate only changes Commitlint in a folder and Oxfmt on standard input', async () => {
  const pack = await commitlintFolderPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  const old = json('pack.yml', previous);
  assert.deepEqual(old.rules.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(pack.rules[index])).map(({id}) => id).sort(),
    [...changedRules].sort());
  assert.deepEqual(pack.rules.slice(0, old.rules.length).map(({id}) => id), old.rules.map(({id}) => id));
  assert.deepEqual(pack.rules.slice(old.rules.length).map(({id}) => id), addedRules);
  assert.deepEqual({...pack, version: null, rules: null}, {...old, version: null, rules: null});
  // Shield refuses a larger pack.
  assert.ok(statSync(new URL('pack.yml', directory)).size < 1024 * 1024);
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('the new forms are decided the same way with Baseline installed', {skip}, () => {
  const folder = mkdtempSync(join(tmpdir(), 'node-commitlint-'));
  try {
    assertWithBaseline(folder, fileURLToPath(root), [...commitlintFolderCases.cases, pipedMessageCase]);
  } finally { rmSync(folder, {recursive: true, force: true}); }
});

test('Shield checks the real folder, configuration and message', {skip}, () => {
  const folder = realpathSync(mkdtempSync(join(tmpdir(), 'node-commitlint-')));
  try {
    const project = join(folder, 'project');
    for (const name of ['project/packages/api', 'outside']) mkdirSync(join(folder, name), {recursive: true});
    for (const name of ['project/commitlint.config.mjs', 'project/acme.txt', 'outside/acme.txt']) writeFileSync(join(folder, name), 'acme\n');
    symlinkSync(join(folder, 'outside'), join(project, 'packages/link'));
    assertWithBaseline(folder, project, [
      ['packages/api commitlint', 'allow'],
      [`${project}/packages/api commitlint`, 'allow'],
      [`packages/api commitlint --config ${project}/commitlint.config.mjs`, 'allow'],
      [`packages/api commitlint --edit ${project}/acme.txt`, 'allow'],
      [`packages/api commitlint --edit ${folder}/outside/acme.txt`, 'ask'],
      ['packages/link commitlint', 'ask'],
      [`${folder}/outside commitlint`, 'ask'],
    ].map(([command, expected], index) => ({name: `folder-${index}`, argv: ['yarn', '--cwd', ...command.split(' ')], expected})));
  } finally { rmSync(folder, {recursive: true, force: true}); }
});
