import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {shieldVersion} from '../src/packs/baseline/preview.mjs';

// Shield 0.91.0 keeps an unquoted wildcard that matches no file as written, as
// Bash does, also in a folder name. `curl -s http://[::1]:8080/status` is then
// the same loopback fetch as its quoted form, which Baseline allows; earlier
// versions couldn't resolve the URL and asked.
const loopbackUrl = {name: 'loopback-ipv6-loopback-recommended', before: 'ask', from091: 'allow'};

/**
 * The path of published Baseline fixtures to run with the selected Shield.
 * Published files keep their bytes, so for Shield 0.91.0 and later a temporary
 * copy carries the one changed decision. Every row still runs.
 */
export function baselineFixtures(t, file) {
  const [major, minor] = shieldVersion().split('.').map(Number);
  if (major === 0 && minor < 91) return file;
  const document = JSON.parse(readFileSync(file, 'utf8'));
  const row = document.cases.find(({name}) => name === loopbackUrl.name);
  if (!row) return file;
  assert.equal(row.expected, loopbackUrl.before);
  row.expected = loopbackUrl.from091;
  const directory = mkdtempSync(join(tmpdir(), 'shield-091-fixtures-'));
  t.after(() => rmSync(directory, {recursive: true, force: true}));
  const copy = join(directory, 'cases.json');
  writeFileSync(copy, JSON.stringify(document));
  return copy;
}
