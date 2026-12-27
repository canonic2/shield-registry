// Remembers, between test runs, which checks of published files passed. Their
// bytes never change, so a check with the same inputs gives the same result.
// Pending packs are never remembered: a release checks them in full.
//
// A key must cover everything the check reads. Fixtures can also look at files
// in the checkout, such as whether a path exists, which no key covers. Passes
// therefore expire, and `npm test -- --no-cache`, `npm run release -- … --full`
// and CI check everything again.
import {createHash} from 'node:crypto';
import {mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync} from 'node:fs';
import {join, relative, resolve, sep} from 'node:path';

export const registry = resolve(import.meta.dirname, '..');
// Ignored by Git, and removed when `npm ci` installs other dependencies.
export const passesDirectory = join(registry, 'node_modules/.cache/shield-registry-passes');
const lifetime = 30 * 24 * 60 * 60 * 1000;

export const digest = value => createHash('sha256').update(value).digest('hex');

/** Whether a file is part of a published pack version, with its published bytes. */
export function isPublished(path) {
  const name = relative(registry, resolve(registry, path)).split(sep).join('/');
  if (!/^packs\/canonic\/[^/]+\/[^/]+\/[^/]+$/.test(name)) return false;
  try { return readFileSync(join(registry, name)).equals(readFileSync(join(registry, 'public', name))); } catch { return false; }
}

/**
 * The passes in a folder. The test runner names it in the environment; without
 * one, nothing is remembered. `key` is a digest of the check and its inputs.
 */
export function pastPasses(directory = process.env.REGISTRY_PAST_PASSES) {
  const entry = key => join(directory, `${key}.json`);
  const expired = path => Date.now() - statSync(path).mtimeMs > lifetime;
  return {
    /** The value remembered for a check that passed, or undefined. */
    recall(key) {
      if (!directory) return undefined;
      try { return expired(entry(key)) ? undefined : JSON.parse(readFileSync(entry(key), 'utf8')); } catch { return undefined; }
    },
    /** Remember a pass. Workers can write the same one at once. */
    remember(key, value = true) {
      if (!directory) return;
      mkdirSync(directory, {recursive: true});
      const partial = `${entry(key)}.${process.pid}.tmp`;
      writeFileSync(partial, JSON.stringify(value));
      renameSync(partial, entry(key));
    },
    prune() {
      let names = [];
      try { names = readdirSync(directory); } catch {}
      for (const name of names) if (expired(join(directory, name))) rmSync(join(directory, name), {force: true});
    },
  };
}
