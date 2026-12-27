import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedCapabilities, addedGates, addedRules, caseFiles, changedRules, commandIndex, directory, findDeletionsPack, guide, previous} from '../../../src/packs/baseline/build-find-deletions.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

const skip = !process.env.SHIELD_BINARY;

test('the candidate only changes how find deletions and unreadable file lists are decided', async () => {
  const pack = await findDeletionsPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  const old = json('pack.yml', previous);
  const kept = pack.rules.slice(0, old.rules.length);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(({id}) => id), addedRules);
  assert.deepEqual(kept.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index])).map(({id}) => id).sort(),
    [...changedRules].sort());
  assert.deepEqual(pack.preconditions.map(({id}) => id), addedGates);
  assert.deepEqual(pack.capabilities.filter(name => !old.capabilities.includes(name)), addedCapabilities);
  const rest = {version: null, rules: null, preconditions: null, capabilities: null};
  assert.deepEqual({...pack, ...rest}, {...old, ...rest});
});

test('a reader Shield could not resolve gets no advice from the pack', async () => {
  // Advice here would replace Shield's message, which quotes the command.
  const {rules} = await findDeletionsPack();
  for (const id of ['shared-unsupported-cat', 'review-find']) {
    const rule = rules.find(entry => entry.id === id);
    assert.deepEqual([rule.decision, rule.fallback, rule.guidance], ['ask', true, undefined], id);
  }
  for (const {id, guidance} of rules.filter(({guidance}) => /rotat|replaced by another file/.test(guidance?.message ?? '')))
    assert.ok(id === 'review-tail-rotating', `${id}: ${guidance.message}`);
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('Shield checks the real folders that find deletes from', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-find-')));
  try {
    const project = join(root, 'project');
    for (const file of ['project/build/acme.log', 'project/.git/HEAD', 'project/.shield/config.yml', 'outside/acme.txt']) {
      mkdirSync(dirname(join(root, file)), {recursive: true});
      writeFileSync(join(root, file), 'acme\n');
    }
    symlinkSync(join(root, 'outside'), join(project, 'link'));
    const file = join(root, 'cases.json');
    const cases = [
      ['find build -mindepth 1 -delete', 'allow'],
      [`find ${project}/build -name acme.log -delete`, 'allow'],
      ['find link/ -mindepth 1 -delete', 'ask'],
      ['find build link/acme.txt -delete', 'ask'],
      [`find ${root}/outside -mindepth 1 -delete`, 'ask'],
      ['find . -mindepth 1 -delete', 'ask'],
      [`find ${project} -mindepth 1 -delete`, 'ask'],
      ['find .git -delete', 'ask'],
    ].map(([command, expected], index) => ({name: `folder-${index}`, argv: command.split(' '), expected}));
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    assert.equal(runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file], {cwd: project}).count, cases.length);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
