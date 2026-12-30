import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync, statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';
import {buildPack, caseFiles, commandIndex, directory, guide, previous, version} from '../../../src/packs/node/build-declared-installs.mjs';
import {runShieldFixtures} from '../../../src/validation/shield-fixtures.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';

test('only declared installs, manager inspection and pnpm script options change', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, guide, files: await caseFiles()});
  assert.ok(statSync(new URL('pack.yml', directory)).size < 1024 * 1024);
  const old = json('pack.yml', previous);
  for (const id of ['npm-install', 'npm-folder-npm-install']) {
    const rule = old.rules.find(rule => rule.id === id);
    assert.equal(rule.conditions.arguments.operands, false);
    rule.conditions.arguments.flags.push('--package-lock-only');
    if (id === 'npm-folder-npm-install') rule.requirements.argument_paths.grammar.flags.push('--package-lock-only');
  }
  const managers = old.rules.find(rule => rule.id === 'manager-scripts').conditions.executable;
  for (const [index, rule] of old.rules.entries()) {
    const candidate = pack.rules[index];
    if (isDeepStrictEqual(rule.conditions.executable, managers)) {
      const selector = candidate.conditions.executable;
      const pattern = new RegExp('^(?:' + selector.regex + ')$');
      for (const executable of managers.one_of) assert.match(executable, pattern);
      for (const other of ['npm', 'yarnx', 'corepack', './pnpm', '/other/pnpm']) assert.doesNotMatch(other, pattern);
      rule.conditions.executable = selector;
    }
    if (/(?:pnpm|yarn)-folder-(?:equals-)?scripts$/.test(rule.id)) {
      const script = rule.conditions.arguments.prefix.at(-1).not;
      script.regex = script.regex.replace(/\\x(..)/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
    if (/^(?:corepack-pnpm-)?manager-unlisted(?:-review)?$/.test(rule.id))
      rule.guidance.message = candidate.guidance.message;
    if (/(?:^|-)(?:npm|yarn)-install$/.test(rule.id)) {
      for (const flag of ['--offline', '--prefer-offline']) {
        if (!rule.conditions.arguments.flags.includes(flag)) rule.conditions.arguments.flags.push(flag);
      }
      if (rule.requirements) rule.requirements.argument_paths.grammar.flags = rule.conditions.arguments.flags;
    } else if (/(?:^|-)pnpm-install-options$/.test(rule.id)) {
      rule.conditions.arguments.rest.match = candidate.conditions.arguments.rest.match;
    }
  }
  for (const [index, gate] of old.preconditions.entries()) {
    if (/^manager-/.test(gate.id)) {
      const alternatives = pack.preconditions[index].requires_any;
      assert.deepEqual(alternatives[0], gate.requires_any[0]);
      gate.requires_any = alternatives;
    }
  }
  assert.deepEqual({...pack, version: old.version, rules: pack.rules.slice(0, old.rules.length)}, old);
  assert.deepEqual(pack.rules.slice(old.rules.length).map(rule => rule.id), [
    'manager-help-command', 'manager-help-npm', 'manager-help-ci', 'manager-help-config', 'manager-help-yarn',
    'npm-install-options', 'yarn-install-options', 'corepack-npm-npm-install-options', 'corepack-yarn-yarn-install-options',
    ...['pnpm', 'corepack-pnpm'].flatMap(base => ['script', 'dir', 'dir-equals', 'before-dir', 'before-dir-equals']
      .map(suffix => base + '-skip-check-' + suffix)),
  ]);
  assert.equal(readFileSync(new URL('commands.json', directory), 'utf8'), await commandIndex());
});

test('pnpm review guidance identifies the configuration option', {skip: !process.env.SHIELD_BINARY}, t => {
  const {decide} = scratchpad(t, [['baseline', baseline, baselineVersion], ['node', directory, version]]);
  for (const manager of ['pnpm', 'corepack pnpm --dir docs']) {
    const result = decide(manager + ' --config.verifyDepsBeforeRun=install run test');
    assert.equal(result.decision, 'ask');
    assert.match(result.context, /--config\.verifyDepsBeforeRun/);
    assert.doesNotMatch(result.context, /script name does not establish/);
  }
});

test('manager checks also hold with Baseline installed', {skip: !process.env.SHIELD_BINARY}, async () => {
  const [file, document] = (await caseFiles()).at(-1);
  const {count} = runShieldFixtures(process.env.SHIELD_BINARY, fileURLToPath(new URL('pack.yml', directory)),
    [fileURLToPath(new URL(file, directory))], {withPacks: [fileURLToPath(new URL('../../baseline/0.21.31/pack.yml', directory))]});
  assert.equal(count, document.cases.length);
});

test('Shield decides all Node fixtures', {skip: !process.env.SHIELD_BINARY}, () => assertShieldFixtures(directory));
