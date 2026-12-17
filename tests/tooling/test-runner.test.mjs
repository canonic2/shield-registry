import assert from 'node:assert/strict';
import childProcess, { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { discoverTests, resolveTests } from '../../test-support/discovery.mjs';
import { balance, formatOne, testFiles } from '../../test-support/runner.mjs';
import { runShieldFixtures } from '../../src/validation/shield-fixtures.mjs';

const cache = fileURLToPath(new URL('../../test-support/shield-replay-cache.mjs', import.meta.url));

test('discovery separates native tests and resolves published paths to one test file', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const test = 'tests/packs/node/node-host-tests.test.mjs';
  const regular = discoverTests(root);
  const native = discoverTests(root, { native: true });
  assert.ok(regular.includes(test));
  assert.ok(native.includes('tests/native/node-native.test.mjs'));
  assert.ok(native.every(file => !regular.includes(file)));
  assert.deepEqual(resolveTests(root, ['tests/*.test.mjs']), regular);
  assert.deepEqual(resolveTests(root, ['scripts/node-host-tests.test.mjs', 'tests/node-host-tests.test.mjs', test]), [test]);
});

test('a folder runs its test files, each sorted by the pack format it checks', () => {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  const files = testFiles(root, ['tests/packs/rust/', 'tests/packs/rust/rust-pack.test.mjs']);
  assert.deepEqual(files, discoverTests(root).filter(file => file.startsWith('tests/packs/rust/')));
  // Format 1 tests run without Shield, which reads only format 2.
  assert.equal(formatOne('tests/packs/rust/rust-pack.test.mjs'), true);
  assert.equal(formatOne('tests/packs/rust/rust-output-grants.test.mjs'), false);
});

test('balance spreads files by recorded duration, longest first', () => {
  const timings = {a: 100, b: 60, c: 50, d: 40, e: 10};
  const shards = balance(['a', 'b', 'c', 'd', 'e'], 2, timings);
  const total = shard => shard.reduce((sum, file) => sum + timings[file], 0);
  // Longest first: a | b, c to b (110), d to a (140), e to b (120).
  assert.deepEqual(shards.map(total).sort((x, y) => x - y), [120, 140]);
  assert.deepEqual(shards.flat().sort(), ['a', 'b', 'c', 'd', 'e']);
  for (const shard of shards) assert.deepEqual(shard, [...shard].sort());
});

test('balance treats unrecorded files as the median and never makes empty shards', () => {
  assert.equal(balance(['a', 'b'], 8, {}).length, 2);
  const shards = balance(['a', 'new', 'b', 'c'], 2, {a: 30, b: 10, c: 20});
  assert.deepEqual(shards.map(shard => shard.length).sort(), [2, 2]);
});

test('the replay cache reuses identical passing replays only', t => {
  const owner = mkdtempSync(join(tmpdir(), 'shield-replay-cache-test-'));
  t.after(() => rmSync(owner, {recursive: true, force: true}));
  const calls = join(owner, 'calls.log');
  const target = join(owner, 'fake-shield.mjs');
  // Counts calls, prints its arguments, and fails when a cases file says so.
  writeFileSync(target, `#!/usr/bin/env node
import {appendFileSync, readFileSync} from 'node:fs';
appendFileSync(${JSON.stringify(calls)}, process.argv.slice(2).join(' ') + '\\n');
const index = process.argv.indexOf('--cases');
const failing = index > 0 && readFileSync(process.argv[index + 1], 'utf8').includes('fail');
process.stdout.write(JSON.stringify({args: process.argv.slice(2)}));
process.exit(failing ? 1 : 0);
`);
  chmodSync(target, 0o755);
  const cases = join(owner, 'cases.json');
  const replays = join(owner, 'replays');
  const env = {...process.env, SHIELD_REPLAY_TARGET: target, SHIELD_REPLAY_CACHE: replays};
  const run = (...args) => spawnSync(cache, args, {env, cwd: owner, encoding: 'utf8'});
  const count = () => readFileSync(calls, 'utf8').split('\n').filter(Boolean).length;

  writeFileSync(cases, '{"cases": ["pass"]}');
  const first = run('__internal', 'test-pack', '--pack', cases, '--cases', cases);
  const second = run('__internal', 'test-pack', '--pack', cases, '--cases', cases);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(second.status, 0);
  assert.equal(second.stdout, first.stdout);
  assert.equal(count(), 1, 'an identical passing replay is reused');
  assert.equal(readFileSync(join(replays, 'hits.log'), 'utf8').split('\n').filter(Boolean).length, 1);

  writeFileSync(cases, '{"cases": ["pass", "changed"]}');
  assert.equal(run('__internal', 'test-pack', '--pack', cases, '--cases', cases).status, 0);
  assert.equal(count(), 2, 'changed file contents miss the cache');

  writeFileSync(cases, '{"cases": ["fail"]}');
  assert.equal(run('__internal', 'test-pack', '--pack', cases, '--cases', cases).status, 1);
  assert.equal(run('__internal', 'test-pack', '--pack', cases, '--cases', cases).status, 1);
  assert.equal(count(), 4, 'failures always run again');

  assert.equal(run('--version').status, 0);
  assert.equal(run('--version').status, 0);
  assert.equal(count(), 6, 'other commands pass straight through');
  assert.ok(existsSync(replays));

  const copy = join(owner, 'copied-cases.json');
  writeFileSync(cases, '{"cases": ["pass"]}');
  writeFileSync(copy, readFileSync(cases));
  const originalBatch = ['__internal', 'test-pack', '--pack', cases, '--cases', cases, `--cases=${cases}`];
  assert.equal(run(...originalBatch).status, 0);
  assert.equal(run(...originalBatch).status, 0);
  const copiedBatch = [...originalBatch.slice(0, -1), `--cases=${copy}`];
  assert.deepEqual(JSON.parse(run(...copiedBatch).stdout).args, copiedBatch);
  assert.equal(count(), 8, 'identical batches reuse reports only at the same fixture paths');
});

test('the fixture runner bounds batches and uses single files with older Shield versions', t => {
  const owner = mkdtempSync(join(tmpdir(), 'shield-fixture-test-'));
  t.after(() => rmSync(owner, {recursive: true, force: true}));
  const files = Array.from({length: 17}, (_, index) => join(owner, `cases-${index + 1}.json`));
  for (const path of files) writeFileSync(path, JSON.stringify({cases: [{name: 'fixture'}]}));
  const runs = [];
  t.mock.method(childProcess, 'spawnSync', (shield, args) => {
    if (args[0] === '--version') return {status: 0, stdout: `shield ${shield}\n`};
    const paths = args.flatMap((arg, index) => arg === '--cases' ? [args[index + 1]] : []);
    runs.push(paths);
    const reports = paths.map(path => ({path, passed: true, cases: [{name: 'fixture', passed: true}]}));
    const report = reports.length === 1 ? reports[0] : {passed: true, files: reports};
    return {status: 0, stdout: JSON.stringify(report)};
  });
  assert.deepEqual(runShieldFixtures('0.79.0', 'pack.yml', files), {count: 17, invocations: 2});
  assert.deepEqual(runs, [files.slice(0, 16), files.slice(16)]);
  runs.length = 0;
  assert.deepEqual(runShieldFixtures('0.78.0', 'pack.yml', files.slice(0, 2)), {count: 2, invocations: 2});
  assert.deepEqual(runs, [[files[0]], [files[1]]]);
});
