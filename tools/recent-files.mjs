#!/usr/bin/env node
// Read-only metadata inspection for the publish-packs active-edit check.
import { readdir, lstat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const usage = 'Usage: node tools/recent-files.mjs [--limit 1..100]\nLists newest files in src/packs, packs and tests (default: 15). Skips symlinks.';
const args = process.argv.slice(2);
let limit = 15;
if (args.length === 1 && args[0] === '--help') {
  console.log(usage);
  process.exit(0);
}
if (args.length) {
  if (args.length !== 2 || args[0] !== '--limit' || !/^(?:[1-9][0-9]?|100)$/.test(args[1])) {
    console.error(usage);
    process.exit(1);
  }
  limit = Number(args[1]);
}

const root = fileURLToPath(new URL('../', import.meta.url));
const files = [];
async function walk(relative) {
  try {
    const metadata = await lstat(join(root, relative));
    if (metadata.isSymbolicLink()) return;
    if (metadata.isFile()) files.push({ path: relative, modified: metadata.mtimeMs });
    else if (metadata.isDirectory()) {
      for (const entry of await readdir(join(root, relative))) await walk(join(relative, entry));
    }
  } catch (error) {
    // An editor may remove a file while the scan is running.
    if (error.code !== 'ENOENT') throw error;
  }
}
try {
  for (const directory of ['src/packs', 'packs', 'tests']) await walk(directory);
  files.sort((a, b) => b.modified - a.modified || a.path.localeCompare(b.path));
  const now = Date.now();
  for (const file of files.slice(0, limit)) {
    console.log(`${Math.floor((now - file.modified) / 1000)}s ${JSON.stringify(file.path)}`);
  }
} catch (error) {
  console.error(`recent-files: ${error.message}`);
  process.exitCode = 1;
}
