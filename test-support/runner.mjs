// Each worker runs its files serially and shares schema compilation. Files are
// spread across workers by their last recorded duration, longest first, and
// identical passing Shield fixture replays are reused within one run.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isMain } from '../src/main.mjs';
import { resolveTests } from './discovery.mjs';

const root = resolve(import.meta.dirname, '..');
const timingsPath = join(root, '.test-timings.json');
const replayCache = join(import.meta.dirname, 'shield-replay-cache.mjs');
const timingReporter = join(import.meta.dirname, 'test-timing-reporter.mjs');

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

export async function runTests(shield, paths, workbench, hub, jobs = 1, {cache = true, native = false} = {}) {
  const rg = spawnSync('which', ['rg'], { encoding: 'utf8' }).stdout?.trim();
  if (!Number.isSafeInteger(jobs) || jobs < 1) throw Error('--jobs must be a positive integer');
  const files = resolveTests(root, paths, { native });
  const run = mkdtempSync(join(tmpdir(), 'shield-registry-tests-'));
  const replay = cache && shield ? join(run, 'replays') : undefined;
  // Tests may run Shield with a PATH that has no node, so the stand-in names
  // this Node by absolute path rather than relying on `#!/usr/bin/env node`.
  const quote = value => `'${value.replaceAll("'", "'\\''")}'`;
  const replayBinary = join(run, 'shield');
  if (replay) writeFileSync(replayBinary,
    `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(replayCache)} "$@"\n`, { mode: 0o755 });
  const options = {
    cwd: root, stdio: 'inherit',
    env: { ...process.env,
      ...(shield ? { SHIELD_BINARY: replay ? replayBinary : shield } : {}),
      ...(replay ? { SHIELD_REPLAY_TARGET: shield, SHIELD_REPLAY_CACHE: replay } : {}),
      ...(workbench ? { WORKBENCH_BINARY: workbench } : {}), ...(hub ? { HUB_BINARY: hub } : {}), ...(rg ? { RG_BINARY: rg } : {}) },
  };
  try {
    const previous = readTimings();
    const estimated = Object.fromEntries(files.map(file =>
      [file, previous[file] ?? previous[`tests/${basename(file)}`]]));
    const shards = balance(files, jobs, estimated);
    const results = await Promise.allSettled(shards.map((shard, index) => new Promise((resolve, reject) => {
      const worker = spawn(process.execPath, ['--test', '--test-isolation=none', '--test-concurrency=1',
        '--test-reporter=spec', '--test-reporter-destination=stdout',
        `--test-reporter=${pathToFileURL(timingReporter).href}`, `--test-reporter-destination=${join(run, `timings-${index}.json`)}`,
        ...shard], options);
      worker.once('error', reject);
      worker.once('close', status => resolve(status ?? 1));
    })));
    for (const result of results) if (result.status === 'rejected') throw result.reason;
    const timings = readTimings();
    for (const index of shards.keys()) {
      const path = join(run, `timings-${index}.json`);
      if (existsSync(path)) try { Object.assign(timings, JSON.parse(readFileSync(path, 'utf8'))); } catch {}
    }
    writeFileSync(timingsPath, JSON.stringify(Object.fromEntries(Object.entries(timings).sort()), null, 2) + '\n');
    if (replay && existsSync(join(replay, 'hits.log'))) {
      const hits = readFileSync(join(replay, 'hits.log'), 'utf8').split('\n').filter(Boolean).length;
      console.log(`Reused ${hits} identical passing Shield fixture replays.`);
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
