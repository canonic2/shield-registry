#!/usr/bin/env node
// Stands in for the Shield binary during one test run. Many tests replay the
// same published pack and fixtures; Shield decides an identical replay the same
// way, so a passing `__internal test-pack` result is reused for the rest of the
// run. The key covers the Shield binary, every argument, the
// working directory and the environment. Failures are never reused, and every
// other command passes straight through. The cache is deleted after the run.
//
// A replay of published packs and fixtures alone is also reused by later runs.
// Fixtures see an empty environment and no project configuration, so its key
// leaves the environment out; `past-passes.mjs` describes the limits.
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { digest, isPublished, pastPasses, registry } from './past-passes.mjs';

const target = process.env.SHIELD_REPLAY_TARGET;
const directory = process.env.SHIELD_REPLAY_CACHE;
const args = process.argv.slice(2);

// Exit only once piped output has been taken in full.
const finish = (stdout, stderr, status) =>
  process.stdout.write(stdout, () => process.stderr.write(stderr, () => process.exit(status)));

function fileDigest(arg) {
  try {
    const path = resolve(arg);
    return statSync(path).isFile() ? `file:${digest(readFileSync(path))}` : undefined;
  } catch { return undefined; }
}

/** Whether every pack and fixture file is published, and the fixture project is this checkout. */
function published() {
  // Anything but these options must be a published file, so an unknown one isn't reused.
  const files = args.slice(2).filter(arg => !['--pack', '--with-pack', '--cases', '--json'].includes(arg));
  return files.length > 0 && resolve(process.cwd()) === registry && files.every(isPublished);
}

function replayKey(variables = process.env) {
  const environment = Object.entries(variables)
    .filter(([name]) => !name.startsWith('SHIELD_REPLAY_'))
    .sort(([a], [b]) => a.localeCompare(b));
  const batched = args.filter(arg => arg === '--cases' || arg.startsWith('--cases=')).length > 1;
  return digest(JSON.stringify({
    target, targetFile: fileDigest(target), cwd: process.cwd(), environment,
    args: args.map((arg, index) => {
      const option = /^(--[^=]+)=(.*)$/.exec(arg);
      // Batch reports label results with the literal fixture paths.
      if (batched && (option?.[1] === '--cases' || args[index - 1] === '--cases'))
        return [arg, fileDigest(option?.[2] ?? arg)];
      return option ? `${option[1]}=${fileDigest(option[2]) ?? option[2]}` : fileDigest(arg) ?? arg;
    }),
  }));
}

function cachedReplay(entry) {
  try { return JSON.parse(readFileSync(entry, 'utf8')); } catch { return undefined; }
}

function main() {
  if (!target || !directory) {
    process.stderr.write('shield-replay-cache: SHIELD_REPLAY_TARGET and SHIELD_REPLAY_CACHE are required\n');
    return process.exit(2);
  }
  if (args[0] !== '__internal' || args[1] !== 'test-pack') {
    const result = spawnSync(target, args, {stdio: 'inherit'});
    if (result.error) throw result.error;
    return process.exit(result.status ?? 1);
  }
  const entry = join(directory, `${replayKey()}.json`);
  const past = pastPasses();
  const pastKey = published() ? replayKey({}) : undefined;
  const cached = cachedReplay(entry) ?? (pastKey && past.recall(pastKey));
  if (cached) {
    mkdirSync(directory, {recursive: true});
    appendFileSync(join(directory, 'hits.log'), `${args.join(' ')}\n`);
    return finish(cached.stdout, cached.stderr, 0);
  }

  const result = spawnSync(target, args, {stdio: ['inherit', 'pipe', 'pipe'], maxBuffer: 1024 * 1024 * 1024});
  if (result.error) throw result.error;
  const stdout = result.stdout.toString('utf8');
  const stderr = result.stderr.toString('utf8');
  if (result.status === 0) {
    mkdirSync(directory, {recursive: true});
    const partial = `${entry}.${process.pid}.tmp`;
    writeFileSync(partial, JSON.stringify({stdout, stderr}));
    renameSync(partial, entry);
    if (pastKey) past.remember(pastKey, {stdout, stderr});
  }
  return finish(stdout, stderr, result.status ?? 1);
}

main();
