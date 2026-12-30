import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {shieldVersion} from '../src/packs/baseline/preview.mjs';
import {newerSearches} from '../src/packs/baseline/find-newer-searches.mjs';

// Decisions that a later Shield 0.x release changed for an unchanged rule.
const changes = [
  // Shield 0.91.0 keeps an unquoted wildcard that matches no file as written, as
  // Bash does, also in a folder name. `curl -s http://[::1]:8080/status` is then
  // the same loopback fetch as its quoted form, which Baseline allows; earlier
  // versions couldn't resolve the URL and asked.
  {since: 91, name: 'loopback-ipv6-loopback-recommended', before: 'ask', after: 'allow'},
  // Shield 0.94.0 checks the file that `find -newer` compares with.
  ...newerSearches.map(name => ({since: 94, name, before: 'deny', after: 'allow'})),
  // Shield 0.95.0 reads braces the same way in POSIX source as in Bash. A pair
  // that is neither a list nor a sequence stays literal, so Docker's unquoted
  // `{{.Server.Os}}` is the same argument as the quoted form the pack allows.
  {since: 95, name: 'version-host-unquoted-posix-recommended', before: 'ask', after: 'allow'},
];

/**
 * The path of published fixtures to run with the selected Shield.
 * Published files keep their bytes, so a temporary copy carries the decisions
 * that this Shield changed. Every row still runs.
 */
export function publishedFixtures(t, file) {
  const [major, minor] = shieldVersion().split('.').map(Number);
  const document = JSON.parse(readFileSync(file, 'utf8'));
  let changed = false;
  for (const {since, name, before, after} of changes) {
    if (major === 0 && minor < since) continue;
    // Later pack versions already expect the new decision.
    const row = document.cases.find(row => row.name === name && row.expected !== after);
    if (!row) continue;
    if (row.expected !== before) throw Error(`${name} expected ${row.expected}, not ${before}`);
    row.expected = after;
    changed = true;
  }
  if (!changed) return file;
  const directory = mkdtempSync(join(tmpdir(), 'published-baseline-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const copy = join(directory, 'cases.json');
  writeFileSync(copy, JSON.stringify(document));
  return copy;
}

export const baselineFixtures = publishedFixtures;
