import childProcess from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

// Shield 0.79 accepts up to 16 fixture files per invocation. Registry fixture
// files are at most 1 MiB each, well within Shield's aggregate input limit.
const maxBatchFiles = 16;
const batchSupport = new Map();

function supportsBatch(shield) {
  if (!batchSupport.has(shield)) {
    const result = childProcess.spawnSync(shield, ['--version'], { encoding: 'utf8', timeout: 10_000 });
    const version = /^shield (\d+)\.(\d+)\.\d+(?:\s|$)/.exec(result.stdout ?? '');
    batchSupport.set(shield, result.status === 0 && !!version && (+version[1] > 0 || +version[2] >= 79));
  }
  return batchSupport.get(shield);
}

/** Evaluate every JSON fixture with the same pack, companion packs and working directory. */
export function runShieldFixtures(shield, pack, files, { cwd, withPacks = [], json = false } = {}) {
  const size = files.length > 1 && supportsBatch(shield) ? maxBatchFiles : 1;
  const packArgs = ['__internal', 'test-pack', '--pack', pack, ...withPacks.flatMap(path => ['--with-pack', path])];
  let count = 0;
  let invocations = 0;
  for (let start = 0; start < files.length; start += size) {
    const batch = files.slice(start, start + size);
    const args = [...packArgs, ...batch.flatMap(path => ['--cases', path]), ...(json ? ['--json'] : [])];
    const result = childProcess.spawnSync(shield, args, {
      cwd, encoding: 'utf8', timeout: 120_000 * batch.length, maxBuffer: 32 * 1024 * 1024,
    });
    invocations++;
    if (result.error || !result.stdout)
      throw Error(`Shield validation failed: ${result.error?.message || result.stderr?.trim() || result.status}`);
    const report = JSON.parse(result.stdout);
    const reports = batch.length === 1 ? [{...report, path: batch[0]}] : report.files;
    if (result.status !== 0 || report.passed !== true) {
      const failures = reports?.flatMap(({path, cases}) => (cases ?? []).filter(row => !row.passed)
        .map(row => `${path}: ${row.name}: expected ${row.expected}, got ${row.actual}`));
      const detail = failures?.slice(0, 20).join('\n') || report.error?.message || result.stderr?.trim() || result.stdout;
      throw Error(`Shield validation failed: ${detail}`);
    }
    if (reports?.length !== batch.length) throw Error('Shield returned the wrong number of fixture reports');
    for (const [index, path] of batch.entries()) {
      const file = reports[index];
      const expected = JSON.parse(readFileSync(resolve(cwd ?? '.', path))).cases.length;
      if (file.path !== path || file.passed !== true || file.cases?.length !== expected)
        throw Error(`Shield returned an incomplete fixture report for ${path}`);
      count += file.cases.length;
    }
  }
  return {count, invocations};
}
