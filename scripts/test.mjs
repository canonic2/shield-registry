// Each worker runs its files serially and shares schema compilation.
import { spawn, spawnSync } from 'node:child_process';
import { globSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const root = resolve(import.meta.dirname, '..');

export async function runTests(shield, paths = ['scripts/*.test.mjs'], workbench, hub, jobs = 1) {
  const rg = spawnSync('which', ['rg'], { encoding: 'utf8' }).stdout?.trim();
  const options = {
    cwd: root, stdio: 'inherit',
    env: { ...process.env, ...(shield ? { SHIELD_BINARY: shield } : {}), ...(workbench ? { WORKBENCH_BINARY: workbench } : {}), ...(hub ? { HUB_BINARY: hub } : {}), ...(rg ? { RG_BINARY: rg } : {}) },
  };
  if (!Number.isSafeInteger(jobs) || jobs < 1) throw Error('--jobs must be a positive integer');
  let shards = [paths];
  if (jobs > 1) {
    const files = [...new Set(paths.flatMap(path => {
      const matches = globSync(path, { cwd: root });
      if (!matches.length) throw Error(`No tests matched ${path}`);
      return matches;
    }))].sort();
    shards = Array.from({ length: Math.min(jobs, files.length) }, () => []);
    for (const [index, file] of files.entries()) shards[index % shards.length].push(file);
  }
  const results = await Promise.allSettled(shards.map(files => new Promise((resolve, reject) => {
    const worker = spawn(process.execPath, ['--test', '--test-isolation=none', '--test-concurrency=1', ...files], options);
    worker.once('error', reject);
    worker.once('close', status => resolve(status ?? 1));
  })));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
  return results.find(result => result.value !== 0)?.value ?? 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values, positionals } = parseArgs({ allowPositionals: true,
    options: { shield: { type: 'string' }, workbench: { type: 'string' }, hub: { type: 'string' }, native: { type: 'boolean' }, jobs: { type: 'string', default: '1' } } });
  if (values.native && !(values.shield || process.env.SHIELD_BINARY)) throw Error('Native acceptance requires --shield PATH');
  // Tests run from the registry root; resolve relative binary paths from the caller's folder.
  const binary = path => path?.includes('/') ? resolve(path) : path;
  process.exitCode = await runTests(binary(values.shield), positionals.length ? positionals : values.native ? ['scripts/native/*.test.mjs'] : undefined, binary(values.workbench), binary(values.hub), Number(values.jobs));
}
