// Choose the release test files a change can affect. Pure selection lives in
// selectTests; changedPaths reads the checkout.
import {spawnSync} from 'node:child_process';
import {glob, readFile} from 'node:fs/promises';
import {posix, resolve, sep} from 'node:path';
import {isMain} from '../src/main.mjs';
import {isRegularTest} from './discovery.mjs';

// Static and dynamic imports of local modules.
const imports = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.{1,2}\/[^'"]+\.mjs)['"]/g;
const moduleURLs = /\bnew URL\(\s*['"](\.{1,2}\/[^'"]+\.mjs)['"]\s*,\s*import\.meta\.url\)/g;
const modulePath = /^(?:src|tests)\/.*\.mjs$/;
const packPath = /^packs\/canonic\/([^/]+)\//;
// Paths that only describe a release, or that the build writes after tests.
const releaseOnly = /^(?:release\.json|README\.md|docs\/|public\/)/;

/**
 * Select test files for the changed paths.
 * `sources` maps repository-relative module paths to their text; `changed` lists
 * repository-relative paths; `variables` names environment variables whose
 * executable changed, such as HUB_BINARY, so the tests that read them rerun.
 * Returns {full, reason} or {full: false, tests}.
 */
export function selectTests(sources, changed, variables = []) {
  const tests = [...sources.keys()].filter(isRegularTest).sort();
  // Launchers, runner infrastructure and assets loaded outside the module graph
  // may affect tests that have no direct import of the changed file.
  const shared = changed.find(path => !releaseOnly.test(path) && !modulePath.test(path) && !packPath.test(path));
  if (shared) return {full: true, reason: `${shared} changed`};
  const closures = new Map(tests.map(test => [test, closure(sources, test)]));
  const selected = new Set(tests.filter(test => variables.some(name => (sources.get(test) ?? '').includes(name))));
  for (const path of changed) {
    const source = modulePath.test(path);
    const pack = packPath.exec(path)?.[1];
    if (!source && !pack) continue;
    const matches = tests.filter(test => source ? closures.get(test).has(path)
      : [...closures.get(test)].some(name =>
        name.startsWith(`src/packs/${pack}/`) || mentions(sources.get(name) ?? '', pack)));
    if (matches.length === 0) return {full: true, reason: `no test covers ${path}`};
    for (const test of matches) selected.add(test);
  }
  return {full: false, tests: [...selected].sort()};
}

function closure(sources, start) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    const path = queue.pop();
    const text = sources.get(path) ?? '';
    for (const [, specifier] of [...text.matchAll(imports), ...text.matchAll(moduleURLs)]) {
      const name = posix.join(posix.dirname(path), specifier);
      if (!seen.has(name)) { seen.add(name); queue.push(name); }
    }
  }
  return seen;
}

// Pack folders are often built from templates, so match the pack name as a
// path segment or quoted word rather than its full folder.
function mentions(text, pack) {
  const name = pack.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`/${name}/|['"\`]${name}['"\`]`).test(text);
}

/** Read source and test modules, keyed by repository-relative path. */
export async function scriptSources(root) {
  const patterns = ['src/**/*.mjs', 'test-support/**/*.mjs', 'tests/**/*.mjs', 'scripts/release.mjs'];
  const paths = await Array.fromAsync(glob(patterns, { cwd: root }));
  return new Map(await Promise.all(paths.map(async path => [path.split(sep).join('/'), await readFile(resolve(root, path), 'utf8')])));
}

/** Paths changed since the published branch, including untracked files. */
export function changedPaths(root, base = 'origin/main') {
  const git = args => {
    const result = spawnSync('git', ['-C', root, ...args], {encoding: 'utf8'});
    if (result.error || result.status !== 0) throw Error(`git ${args.join(' ')} failed: ${result.stderr || result.error?.message}`);
    return result.stdout.split('\0').filter(Boolean);
  };
  return [...new Set([...git(['diff', '-z', '--name-only', base]),
    ...git(['ls-files', '-z', '--others', '--exclude-standard'])])].sort();
}

// Usage: node scripts/test-selection.mjs [BASE]
// Prints the tests a release would select for changes since BASE (origin/main).
if (isMain(import.meta.url)) {
  const root = resolve(import.meta.dirname, '..');
  const selection = selectTests(await scriptSources(root), changedPaths(root, process.argv[2]));
  console.log(selection.full ? `Every test: ${selection.reason}.` : selection.tests.join('\n') || 'No affected tests.');
}
