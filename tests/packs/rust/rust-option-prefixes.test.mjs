import assert from 'node:assert/strict';
import test from 'node:test';
import {directory as baseline, version as baselineVersion} from '../../../src/packs/baseline/build-text-filters.mjs';
import {buildPack, caseFiles, changedRules, directory, guide, previous, version} from '../../../src/packs/rust/build-option-prefixes.mjs';
import {assertRelease, assertShieldFixtures, json} from '../../../test-support/pack-release.mjs';
import {scratchpad} from '../../../test-support/scratchpad.mjs';

const skip = !process.env.SHIELD_BINARY;

test('only Cargo fallback argument_paths grammars change in Rust 0.3.1', async () => {
  const pack = await buildPack();
  await assertRelease({directory, pack, files: await caseFiles(), guide: guide()});
  assert.deepEqual(json('commands.json', directory), json('commands.json', previous));
  const old = json('pack.yml', previous);
  const changed = new Set(changedRules);
  for (const id of changedRules) {
    const before = old.rules.find(rule => rule.id === id);
    const after = pack.rules.find(rule => rule.id === id);
    assert.deepEqual(after.requirements.argument_paths.grammar, {
      ...before.requirements.argument_paths.grammar,
      flags: [...before.requirements.argument_paths.grammar.flags, '--workspace'],
      optional_values: ['--bin'],
    });
  }
  const unchanged = policy => policy.rules.filter(rule => !changed.has(rule.id));
  assert.deepEqual({...pack, rules: unchanged(pack)}, {...old, version, rules: unchanged(old)});
});

test('Shield decides every Rust fixture', {skip}, () => assertShieldFixtures(directory));

test('cargo --workspace and --bin work through the native hook with Baseline installed', {skip: skip || process.platform === 'win32'}, t => {
  const {decide, scratch} = scratchpad(t, [['baseline', baseline, baselineVersion], ['rust', directory, version]]);
  for (const command of [
    'cargo tree --locked --duplicates --workspace',
    'cargo clippy --locked --workspace --all-targets',
    'cargo check --locked --workspace',
    'cargo test --locked --workspace',
    'cargo build --locked --bin acme',
    'cargo build --locked --bin=acme',
    `cargo build --locked --offline --bin acme --jobs 4 --target-dir ${scratch}/build-check`,
    'cargo init --bin',
  ]) {
    assert.equal(decide(command).decision, 'allow', command);
  }
  for (const [command, expected] of [
    ['cargo nextest run --workspace-root /outside', 'ask'],
    ['cargo nextest run --binaries-metadata /outside/binaries.json', 'ask'],
    ['cargo build --locked --offline --bin acme --target-dir /outside/build-check', 'deny'],
  ]) {
    assert.equal(decide(command).decision, expected, command);
  }
});
