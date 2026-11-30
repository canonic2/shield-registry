// Choose the release test files a change can affect. Pure selection lives in
// selectTests; changedPaths and binaryDigest read the checkout and executables.
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {readFile, readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

// `from './x.mjs'`, side-effect `import './x.mjs'` and `import('./x.mjs')`.
const imports = /(?:\bfrom\s*|\bimport\s*\(?\s*)['"]\.\/([^'"]+\.mjs)['"]/g;
// Paths that only describe a release, or that the build writes after tests.
const releaseOnly = /^(?:release\.json|README\.md|docs\/|public\/)/;

/**
 * Select test files for the changed paths.
 * `sources` maps each scripts/ file name to its text; `changed` lists
 * repository-relative paths; `variables` names environment variables whose
 * executable changed, such as HUB_BINARY, so the tests that read them rerun.
 * Returns {full, reason} or {full: false, tests}.
 */
export function selectTests(sources, changed, variables = []) {
  const tests = [...sources.keys()].filter(name => name.endsWith('.test.mjs')).sort();
  const shared = changed.find(path => !releaseOnly.test(path) && !/^(?:scripts|packs)\//.test(path));
  if (shared) return {full: true, reason: `${shared} changed`};
  const closures = new Map(tests.map(test => [test, closure(sources, test)]));
  const selected = new Set(tests.filter(test => variables.some(name => (sources.get(test) ?? '').includes(name))));
  for (const path of changed) {
    const script = /^scripts\/([^/]+\.mjs)$/.exec(path)?.[1];
    const pack = /^packs\/canonic\/([^/]+)\//.exec(path)?.[1];
    if (!script && !pack) continue;
    const matches = tests.filter(test => script ? closures.get(test).has(script)
      : [...closures.get(test)].some(name => mentions(sources.get(name) ?? '', pack)));
    if (matches.length === 0) return {full: true, reason: `no test covers ${path}`};
    for (const test of matches) selected.add(test);
  }
  return {full: false, tests: [...selected].sort()};
}

function closure(sources, start) {
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length) {
    for (const [, name] of (sources.get(queue.pop()) ?? '').matchAll(imports)) {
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

/** Read every scripts/*.mjs file. */
export async function scriptSources(root) {
  const directory = resolve(root, 'scripts');
  const names = (await readdir(directory)).filter(name => name.endsWith('.mjs'));
  return new Map(await Promise.all(names.map(async name => [name, await readFile(resolve(directory, name), 'utf8')])));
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

export async function binaryDigest(path) {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}

// Usage: node scripts/test-selection.mjs [BASE]
// Prints the tests a release would select for changes since BASE (origin/main).
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(import.meta.dirname, '..');
  const selection = selectTests(await scriptSources(root), changedPaths(root, process.argv[2]));
  console.log(selection.full ? `Every test: ${selection.reason}.` : selection.tests.join('\n') || 'No affected tests.');
}
