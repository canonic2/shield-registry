// Each worker runs its files serially and shares schema compilation. Files are
// spread across workers by their last recorded duration, longest first, and
// identical passing Shield fixture replays are reused within one run.
//
// Shield 0.87.0 reads only pack format 2. A test file whose first line is
// `formatOneMarker` checks published format 1 releases only: it runs in a
// worker without SHIELD_BINARY, so its Shield checks skip and its byte, digest
// and reproducibility checks still run.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isMain } from '../src/main.mjs';
import { discoverTests, resolveTests } from './discovery.mjs';
import { passesDirectory, pastPasses } from './past-passes.mjs';

const root = resolve(import.meta.dirname, '..');
const timingsPath = join(root, '.test-timings.json');
const replayCache = join(import.meta.dirname, 'shield-replay-cache.mjs');
const timingReporter = join(import.meta.dirname, 'test-timing-reporter.mjs');

export const formatOneMarker = '// Pack format 1: these releases are checked without Shield, which reads only format 2.';
export const formatOne = file => readFileSync(join(root, file), 'utf8').startsWith(formatOneMarker);

/** Test files for the given paths; a folder stands for the tests in it. */
export function testFiles(directory, paths, options) {
  const suite = discoverTests(directory, options);
  return [...new Set(resolveTests(directory, paths, options).flatMap(path =>
    statSync(join(directory, path)).isDirectory() ? suite.filter(file => file.startsWith(`${path.replace(/\/$/, '')}/`)) : [path]))];
}

function readTimings() {
  try { return JSON.parse(readFileSync(timingsPath, 'utf8')); } catch { return {}; }
}

/** Splits files into at most `jobs` shards, longest recorded duration first. */
export function balance(files, jobs, timings = {}) {
  const known = files.map(file => timings[file]).filter(value => typeof value === 'number').sort((a, b) => a - b);
  // A file without a recorded duration counts as the median one.
  const fallback = known.length ? known[Math.floor(known.length / 2)] : 1;
  const cost = file => typeof timings[file] === 'number' ? timings[file] : fallback;
  const shards = Array.from({length: Math.min(jobs, files.length)}, () => ({files: [], total: 0}));
  for (const file of [...files].sort((a, b) => cost(b) - cost(a) || a.localeCompare(b))) {
    const lightest = shards.reduce((best, shard) => shard.total < best.total ? shard : best);
    lightest.files.push(file);
    lightest.total += cost(file);
  }
  // Within a worker, keep the familiar alphabetical order; it doesn't change the total.
  return shards.map(shard => shard.files.sort());
}

export async function runTests(shield, paths, workbench, hub, jobs = 1, {cache = true, native = false, past = cache} = {}) {
  const rg = spawnSync('which', ['rg'], { encoding: 'utf8' }).stdout?.trim();
  if (!Number.isSafeInteger(jobs) || jobs < 1) throw Error('--jobs must be a positive integer');
  const files = testFiles(root, paths, { native });
  const run = mkdtempSync(join(tmpdir(), 'shield-registry-tests-'));
  const replay = cache && shield ? join(run, 'replays') : undefined;
  // Tests may run Shield with a PATH that has no node, so the stand-in names
  // this Node by absolute path rather than relying on `#!/usr/bin/env node`.
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const replayBinary = join(run, 'shield');
  if (replay) writeFileSync(replayBinary,
    `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(replayCache)} "$@"\n`, { mode: 0o755 });
  // Checks of published packs that passed in an earlier run; see past-passes.mjs.
  const { REGISTRY_PAST_PASSES: _past, ...inherited } = process.env;
  if (past) pastPasses(passesDirectory).prune();
  const options = {
    cwd: root, stdio: 'inherit',
    env: { ...inherited, ...(past ? { REGISTRY_PAST_PASSES: passesDirectory } : {}),
      ...(shield ? { SHIELD_BINARY: replay ? replayBinary : shield } : {}),
      ...(replay ? { SHIELD_REPLAY_TARGET: shield, SHIELD_REPLAY_CACHE: replay } : {}),
      ...(workbench ? { WORKBENCH_BINARY: workbench } : {}), ...(hub ? { HUB_BINARY: hub } : {}), ...(rg ? { RG_BINARY: rg } : {}) },
  };
  try {
    const previous = readTimings();
    const estimated = Object.fromEntries(files.map(file =>
      [file, previous[file] ?? previous[`tests/${basename(file)}`]]));
    const shards = balance(files, jobs, estimated);
    const { SHIELD_BINARY: _, SHIELD_REPLAY_TARGET: __, SHIELD_REPLAY_CACHE: ___, ...withoutShield } = options.env;
    // Each shard runs its Shield files, then its format 1 files without Shield.
    const groups = shards.map(shard => [[shard.filter(file => !formatOne(file)), options],
      [shard.filter(formatOne), {...options, env: withoutShield}]].filter(([group]) => group.length));
    const start = (group, workerOptions, name) => new Promise((resolve, reject) => {
      // Node 24's Maglev compiler can keep a worker busy for minutes after its
      // last test, while it discards pending work on the large schema validators.
      const worker = spawn(process.execPath, ['--no-maglev', '--test','--test-isolation=none', '--test-concurrency=1',
        '--test-reporter=spec', '--test-reporter-destination=stdout',
        `--test-reporter=${pathToFileURL(timingReporter).href}`, `--test-reporter-destination=${join(run, `timings-${name}.json`)}`,
        ...group], workerOptions);
      worker.once('error', reject);
      worker.once('close', status => resolve(status ?? 1));
    });
    const results = await Promise.allSettled(groups.map(async (shard, index) => {
      let status = 0;
      for (const [part, [group, workerOptions]] of shard.entries())
        status = await start(group, workerOptions, `${index}-${part}`) || status;
      return status;
    }));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    const timings = readTimings();
    for (const [index, shard] of groups.entries()) for (const part of shard.keys()) {
      const path = join(run, `timings-${index}-${part}.json`);
      if (existsSync(path)) try { Object.assign(timings, JSON.parse(readFileSync(path, 'utf8'))); } catch {}
    }
    writeFileSync(timingsPath, JSON.stringify(Object.fromEntries(Object.entries(timings).sort()), null, 2) + '\n');
    if (replay && existsSync(join(replay, 'hits.log'))) {
      const hits = readFileSync(join(replay, 'hits.log'), 'utf8').split('\n').filter(Boolean).length;
      console.log(`Reused ${hits} passing Shield fixture replays, from this run or of published packs from earlier ones.`);
    }
    return results.find(result => result.value !== 0)?.value ?? 0;
  } finally {
    rmSync(run, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({ allowPositionals: true, allowNegative: true,
    options: { shield: { type: 'string' }, workbench: { type: 'string' }, hub: { type: 'string' }, native: { type: 'boolean' },
      // CI keeps one worker: parallel workers starved the hosted runner.
      jobs: { type: 'string', default: process.env.CI ? '1' : String(availableParallelism()) },
      cache: { type: 'boolean', default: true } } });
  if (values.native && !(values.shield || process.env.SHIELD_BINARY)) throw Error('Native acceptance requires --shield PATH');
  // Tests run from the registry root; resolve relative binary paths from the caller's folder.
  const binary = path => path?.includes('/') ? resolve(path) : path;
  process.exitCode = await runTests(binary(values.shield), positionals.length ? positionals : undefined,
    binary(values.workbench), binary(values.hub), Number(values.jobs), { cache: values.cache && !values.native, native: values.native });
}
