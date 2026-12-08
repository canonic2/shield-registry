import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Historical command paths are symlinks to their current implementation.
export function isMain(url) {
  const entry = process.argv[1];
  if (!entry) return false;
  if (pathToFileURL(entry).href === url) return true;
  try {
    return pathToFileURL(realpathSync(entry)).href === url;
  } catch {
    return false;
  }
}
