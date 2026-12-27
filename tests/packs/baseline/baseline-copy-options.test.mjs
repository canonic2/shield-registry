import assert from 'node:assert/strict';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync} from 'node:fs';
import {homedir, tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {addedCapabilities, addedRules, caseFiles, changedRules, commandIndex, copyOptionsPack, directory, guide, previous} from '../../../src/packs/baseline/build-copy-options.mjs';
import {gateHelpCases} from '../../../src/packs/baseline/gate-help.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';

const skip = !process.env.SHIELD_BINARY;

test('the candidate only changes the mkdir, cp, sed and Gate policy rules and the find advice', async () => {
  const pack = await copyOptionsPack();
  await assertRelease({directory, pack, guide: guide(), files: await caseFiles()});
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
  const old = json('pack.yml', previous);
  const kept = pack.rules.slice(0, old.rules.length);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(({id}) => id), addedRules);
  assert.deepEqual(kept.filter((rule, index) => JSON.stringify(rule) !== JSON.stringify(old.rules[index])).map(({id}) => id).sort(),
    [...changedRules].sort());
  assert.deepEqual(pack.capabilities.filter(name => !old.capabilities.includes(name)), addedCapabilities);
  assert.deepEqual({...pack, version: null, rules: null, capabilities: null}, {...old, version: null, rules: null, capabilities: null});
});

test('Shield decides every fixture', {skip}, () => assertShieldFixtures(directory));

test('Shield follows links that lead out of a project', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-copy-')));
  try {
    const project = join(root, 'project');
    for (const file of ['project/src/acme.txt', 'project/build/README.md', 'outside/acme.txt']) {
      mkdirSync(dirname(join(root, file)), {recursive: true});
      writeFileSync(join(root, file), 'acme\n');
    }
    symlinkSync(join(root, 'outside'), join(project, 'src/link'));
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases: [
      ['mkdir -m 700 src/link/acme', 'deny'],
      ['cp -R src/link build/acme', 'ask'],
      ['cp -R src/link/ build/acme', 'ask'],
      ['cp -R build src/link/build', 'ask'],
      // The link itself is copied, not the folder it names.
      ['cp -R src build/src', 'allow'],
      ['sed -n {n;p;} src/link/acme.txt', 'deny'],
      ['sed --in-place {n;d;} src/link/acme.txt', 'deny'],
      ['sed --in-place {n;d;} src/acme.txt', 'allow'],
    ].map(([command, expected], index) => ({name: `link-${index}`, argv: command.split(' '), expected}))}));
    assert.equal(runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file], {cwd: project}).count, 8);
  } finally { rmSync(root, {recursive: true, force: true}); }
});

test('Gate help is allowed in a Gate project, and discarding policy files asks', {skip}, () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'baseline-gate-help-')));
  try {
    for (const file of ['gate.yml', 'src/acme.txt', '.shield/config.yml', '.config/shield/rules.yml']) {
      mkdirSync(dirname(join(root, file)), {recursive: true});
      writeFileSync(join(root, file), 'acme\n');
    }
    const gate = join(homedir(), '.local/bin/gate');
    const cases = [...gateHelpCases.cases, {name: 'home-help', argv: [gate, 'discard', '--help'], expected: 'allow'},
      {name: 'home-all', argv: [gate, 'discard', '--all'], expected: 'ask'}];
    const file = join(root, 'cases.json');
    writeFileSync(file, JSON.stringify({schema_version: 2, cases}));
    const pack = (name, version) => fileURLToPath(new URL(`../../../packs/canonic/${name}/${version}/pack.yml`, import.meta.url));
    // Gate's own pack allows a discard, so Baseline's Ask must still decide.
    for (const withPacks of [[], [pack('gate', '0.4.0')]])
      assert.equal(runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)), [file], {cwd: root, withPacks}).count, cases.length);
  } finally { rmSync(root, {recursive: true, force: true}); }
});
