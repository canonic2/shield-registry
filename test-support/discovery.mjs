import { globSync } from 'node:fs';
import { basename, matchesGlob, relative, resolve, sep } from 'node:path';

const regularPatterns = ['tests/packs/**/*.test.mjs', 'tests/registry/**/*.test.mjs', 'tests/tooling/**/*.test.mjs'];
const nativePatterns = ['tests/native/**/*.test.mjs'];
const slash = path => path.split(sep).join('/');

export function isRegularTest(path) {
  return regularPatterns.some(pattern => matchesGlob(path, pattern));
}

export function discoverTests(root, { native = false } = {}) {
  return globSync(native ? nativePatterns : regularPatterns, { cwd: root }).map(slash).sort();
}

export function resolveTests(root, patterns, options) {
  const suite = discoverTests(root, options);
  if (!patterns) {
    if (!suite.length) throw Error('No tests discovered');
    return suite;
  }

  const regular = options?.native ? discoverTests(root) : suite;
  const aliases = new Map();
  for (const file of regular) {
    for (const directory of ['tests', 'scripts']) {
      const alias = `${directory}/${basename(file)}`;
      const targets = aliases.get(alias) ?? [];
      targets.push(file);
      aliases.set(alias, targets);
    }
  }

  const files = new Set();
  for (const pattern of patterns) {
    const key = slash(relative(root, resolve(root, pattern)));
    const matches = new Set(globSync(pattern, { cwd: root }).map(path => slash(relative(root, resolve(root, path)))));
    for (const [alias, targets] of aliases) {
      if (key !== alias && !matchesGlob(alias, key)) continue;
      if (key === alias && targets.length > 1)
        throw Error(`Ambiguous legacy test path ${pattern}. Choose one of: ${targets.join(', ')}`);
      matches.delete(alias);
      for (const target of targets) matches.add(target);
    }
    if (!matches.size) throw Error(`No tests matched ${pattern}`);
    for (const file of matches) files.add(file);
  }
  return [...files].sort();
}
